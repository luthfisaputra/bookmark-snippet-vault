const {
  describe,
  test,
  beforeEach,
  afterEach,
  after,
} = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const app = require('../src/app');
const config = require('../src/config');
const { pool } = require('./helpers/db');
const { hashPassword, verifyPassword } = require('../src/auth/password');
const {
  createSession,
  findUserBySession,
  revokeSession,
} = require('../src/auth/session');
const { generateAuthToken, hashToken } = require('../src/auth/tokens');
const {
  getSentMessages,
  clearSentMessages,
} = require('../src/auth/mailer');
const { resetRateLimits } = require('../src/rateLimit');

let userIds = [];
let sequence = 0;
const PASSWORD = 'security-test-password';
const NEW_PASSWORD = 'new-security-password';

function email(prefix = 'security') {
  sequence += 1;
  return `${prefix}-${Date.now()}-${sequence}@bookmark-vault.invalid`;
}

async function createUser({
  verified = true,
  password = PASSWORD,
  isAdmin = false,
} = {}) {
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, email_verified_at, is_admin)
     VALUES ($1, $2, 'Security Test', $3, $4) RETURNING id, email`,
    [
      email(),
      await hashPassword(password),
      verified ? new Date() : null,
      isAdmin,
    ],
  );
  userIds.push(result.rows[0].id);
  return result.rows[0];
}

async function createToken(
  userId,
  type,
  expiresAt = new Date(Date.now() + 60000),
) {
  const token = generateAuthToken();
  await pool.query(
    'INSERT INTO auth_tokens (user_id, token_hash, type, expires_at) VALUES ($1, $2, $3, $4)',
    [userId, hashToken(token), type, expiresAt],
  );
  return token;
}

async function createInvite(
  createdBy,
  {
    email: boundEmail = null,
    expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000),
    used = false,
    revoked = false,
  } = {},
) {
  const token = generateAuthToken();
  await pool.query(
    `INSERT INTO invites (token_hash, email, created_by, expires_at, used_at, revoked_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      hashToken(token),
      boundEmail,
      createdBy,
      expiresAt,
      used ? new Date() : null,
      revoked ? new Date() : null,
    ],
  );
  return token;
}

function register(invite, address = email()) {
  return request(app).post('/api/auth/register').send({
    token: invite,
    email: address,
    displayName: 'Security User',
    password: PASSWORD,
  });
}

function captureConsole() {
  const original = {
    error: console.error,
    log: console.log,
    warn: console.warn,
  };
  const lines = [];
  for (const key of Object.keys(original)) {
    console[key] = (...args) => {
      lines.push(args.map((value) => String(value)).join(' '));
    };
  }

  return {
    lines,
    restore() {
      Object.assign(console, original);
    },
  };
}

function tokenFromEmail(subjectPattern, pathPattern) {
  const message = getSentMessages().find((item) =>
    subjectPattern.test(item.subject),
  );
  assert.ok(message, `email dengan subjek ${subjectPattern} harus terkirim`);
  const match = message.text.match(pathPattern);
  assert.ok(match, `email harus memuat tautan ${pathPattern}`);
  return { message, token: decodeURIComponent(match[1]) };
}

beforeEach(() => {
  userIds = [];
  clearSentMessages();
  resetRateLimits();
});

afterEach(async () => {
  if (userIds.length) {
    await pool.query('DELETE FROM users WHERE id = ANY($1::integer[])', [
      userIds,
    ]);
  }
  clearSentMessages();
  resetRateLimits();
});

after(() => pool.end());

describe('Audit keamanan auth E2E', () => {
  test('login membuat token sesi baru dan membatalkan sesi lama (session fixation)', async () => {
    const user = await createUser();
    const oldSession = await createSession(user.id);

    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', config.appBaseUrl)
      .set('Cookie', `vault_session=${oldSession.token}`)
      .send({ email: user.email.toUpperCase(), password: PASSWORD })
      .expect(200);

    assert.deepEqual(response.body, { message: 'Berhasil masuk.' });
    const [cookie] = response.headers['set-cookie'];
    assert.match(cookie, /^vault_session=[^;]+;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Max-Age=\d+/);
    assert.equal(
      /(?:^|;\s*)Secure(?:;|$)/.test(cookie),
      config.cookieSecure,
    );

    const newToken = decodeURIComponent(
      cookie.match(/^vault_session=([^;]+)/)[1],
    );
    assert.notEqual(newToken, oldSession.token);
    assert.equal(await findUserBySession(oldSession.token), null);
    assert.ok(await findUserBySession(newToken));

    const sessions = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(sessions.rowCount, 1);
    assert.equal(sessions.rows[0].token_hash, hashToken(newToken));
    assert.notEqual(sessions.rows[0].token_hash, newToken);

    const rendered = JSON.stringify(response.body);
    assert.ok(!rendered.includes(newToken));
    assert.doesNotMatch(rendered, /password_hash|token_hash|\$argon2/);
  });

  test('sesi kedaluwarsa, dicabut, dan sudah logout ditolak 401', async () => {
    const user = await createUser();

    const expired = await createSession(user.id);
    await pool.query(
      "UPDATE sessions SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE token_hash = $1",
      [expired.tokenHash],
    );
    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `vault_session=${expired.token}`)
      .expect(401);

    const revoked = await createSession(user.id);
    await revokeSession(revoked.token);
    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `vault_session=${revoked.token}`)
      .expect(401);

    const active = await createSession(user.id);
    const cookie = `vault_session=${active.token}`;
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(200);
    const cleared = logout.headers['set-cookie'][0];
    assert.match(cleared, /^vault_session=;/);
    assert.match(cleared, /HttpOnly/);
    assert.match(cleared, /Max-Age=0/);

    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
    await request(app).get('/api/auth/me').expect(401);
  });

  test('cookie sesi produksi memiliki HttpOnly, SameSite=Lax, Path=/, Max-Age, dan Secure', () => {
    const child = spawnSync(
      process.execPath,
      [
        '-e',
        `const { setSessionCookie } = require('./src/auth/cookies'); let value; setSessionCookie({ setHeader: (name, header) => { if (name === 'Set-Cookie') value = header; } }, 'opaque', 3600); process.stdout.write(value);`,
      ],
      {
        cwd: path.resolve(__dirname, '..'),
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'production',
          APP_BASE_URL: 'https://vault.example',
          COOKIE_SECURE: 'true',
          MAIL_TRANSPORT: 'json',
          SESSION_TTL_DAYS: '30',
        },
      },
    );
    assert.equal(child.status, 0, child.stderr);
    const cookie = child.stdout;
    assert.match(cookie, /^vault_session=opaque;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Max-Age=3600/);
    assert.match(cookie, /(?:^|;\s*)Secure(?:;|$)/);
  });

  test('rate limit login, forgot-password, resend-verification, register, dan link-preview mengembalikan 429 + Retry-After', async () => {
    const checks = [
      async () => {
        for (let i = 0; i < 5; i += 1) {
          await request(app)
            .post('/api/auth/login')
            .send({ email: 'limit-login@invalid.test', password: 'bad' });
        }
        return request(app)
          .post('/api/auth/login')
          .send({ email: 'limit-login@invalid.test', password: 'bad' });
      },
      async () => {
        for (let i = 0; i < 3; i += 1) {
          await request(app)
            .post('/api/auth/forgot-password')
            .send({ email: 'limit-forgot@invalid.test' });
        }
        return request(app)
          .post('/api/auth/forgot-password')
          .send({ email: 'limit-forgot@invalid.test' });
      },
      async () => {
        for (let i = 0; i < 3; i += 1) {
          await request(app)
            .post('/api/auth/resend-verification')
            .send({ email: 'limit-resend@invalid.test' });
        }
        return request(app)
          .post('/api/auth/resend-verification')
          .send({ email: 'limit-resend@invalid.test' });
      },
      async () => {
        for (let i = 0; i < 10; i += 1) {
          await request(app).post('/api/auth/register').send({});
        }
        return request(app).post('/api/auth/register').send({});
      },
    ];

    for (const trigger of checks) {
      const response = await trigger();
      assert.equal(response.status, 429);
      assert.match(response.headers['retry-after'], /^\d+$/);
      assert.ok(Number(response.headers['retry-after']) > 0);
      assert.equal(typeof response.body.error, 'string');
    }

    const auth = await createUser();
    const session = await createSession(auth.id);
    let preview;
    for (let i = 0; i < 21; i += 1) {
      preview = await request(app)
        .get('/api/link-preview')
        .set('Cookie', `vault_session=${session.token}`)
        .query({ url: 'http://127.0.0.1' });
    }
    assert.equal(preview.status, 429);
    assert.match(preview.headers['retry-after'], /^\d+$/);
    assert.ok(Number(preview.headers['retry-after']) > 0);
  });

  test('login, forgot-password, dan resend-verification memakai respons generik tanpa membocorkan akun', async () => {
    const verified = await createUser();
    const unverified = await createUser({ verified: false });
    const unknown = email();

    const loginResponses = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: verified.email, password: 'wrong-password' })
        .expect(401),
      request(app)
        .post('/api/auth/login')
        .send({ email: unverified.email, password: 'wrong-password' })
        .expect(401),
      request(app)
        .post('/api/auth/login')
        .send({ email: unknown, password: 'wrong-password' })
        .expect(401),
    ]);
    for (const response of loginResponses) {
      assert.deepEqual(response.body, {
        error: 'Email atau kata sandi salah.',
      });
    }

    const forgotResponses = await Promise.all([
      request(app)
        .post('/api/auth/forgot-password')
        .send({ email: verified.email })
        .expect(200),
      request(app)
        .post('/api/auth/forgot-password')
        .send({ email: unverified.email })
        .expect(200),
      request(app)
        .post('/api/auth/forgot-password')
        .send({ email: unknown })
        .expect(200),
    ]);
    assert.deepEqual(forgotResponses[1].body, forgotResponses[0].body);
    assert.deepEqual(forgotResponses[2].body, forgotResponses[0].body);

    const resendResponses = await Promise.all([
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: verified.email })
        .expect(200),
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: unverified.email })
        .expect(200),
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: unknown })
        .expect(200),
    ]);
    assert.deepEqual(resendResponses[1].body, resendResponses[0].body);
    assert.deepEqual(resendResponses[2].body, resendResponses[0].body);
    for (const response of [...forgotResponses, ...resendResponses]) {
      const rendered = JSON.stringify(response.body);
      assert.doesNotMatch(rendered, /token_hash|password_hash|\$argon2/);
      assert.ok(!rendered.includes(verified.email));
      assert.ok(!rendered.includes(unverified.email));
    }
  });

  test('token reset password sekali pakai dan kedaluwarsa, serta mencabut semua sesi', async () => {
    const user = await createUser();
    const token = await createToken(user.id, 'reset_password');
    const sessions = await Promise.all([
      createSession(user.id),
      createSession(user.id),
    ]);

    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: NEW_PASSWORD })
      .expect(200);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'another-valid-password' })
      .expect(400);

    const expiredToken = await createToken(
      user.id,
      'reset_password',
      new Date(Date.now() - 1000),
    );
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: expiredToken, password: 'another-valid-password' })
      .expect(400);

    const [updatedUser, remainingSessions] = await Promise.all([
      pool.query('SELECT password_hash FROM users WHERE id = $1', [user.id]),
      pool.query('SELECT id FROM sessions WHERE user_id = $1', [user.id]),
    ]);
    assert.match(updatedUser.rows[0].password_hash, /^\$argon2id\$/);
    assert.equal(
      await verifyPassword(updatedUser.rows[0].password_hash, NEW_PASSWORD),
      true,
    );
    assert.equal(
      await verifyPassword(updatedUser.rows[0].password_hash, PASSWORD),
      false,
    );
    assert.equal(remainingSessions.rowCount, 0);
    assert.equal(sessions.length, 2);
    for (const session of sessions) {
      await request(app)
        .get('/api/auth/me')
        .set('Cookie', `vault_session=${session.token}`)
        .expect(401);
    }

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: NEW_PASSWORD })
      .expect(200);
    assert.ok(login.headers['set-cookie']);
  });

  test('change-password mencabut sesi lain tetapi mempertahankan sesi aktif', async () => {
    const user = await createUser();
    const [currentSession, otherSession] = await Promise.all([
      createSession(user.id),
      createSession(user.id),
    ]);

    const endpoint = (currentPassword) =>
      request(app)
        .post('/api/auth/change-password')
        .set('Cookie', `vault_session=${currentSession.token}`)
        .send({ currentPassword, newPassword: NEW_PASSWORD });

    await endpoint('wrong-current-password').expect(401);
    let rows = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(rows.rowCount, 2);

    const changed = await endpoint(PASSWORD).expect(200);
    const rendered = JSON.stringify(changed.body);
    assert.doesNotMatch(rendered, /password_hash|token_hash|\$argon2/);

    rows = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.deepEqual(
      rows.rows.map((row) => row.token_hash),
      [currentSession.tokenHash],
    );
    assert.notEqual(otherSession.tokenHash, currentSession.tokenHash);

    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `vault_session=${currentSession.token}`)
      .expect(200);
    await request(app)
      .get('/api/auth/me')
      .set('Cookie', `vault_session=${otherSession.token}`)
      .expect(401);

    const userRow = await pool.query(
      'SELECT password_hash FROM users WHERE id = $1',
      [user.id],
    );
    assert.match(userRow.rows[0].password_hash, /^\$argon2id\$/);
    assert.equal(
      await verifyPassword(userRow.rows[0].password_hash, NEW_PASSWORD),
      true,
    );
  });

  test('token verifikasi email dan undangan sekali pakai, kedaluwarsa, serta undangan terikat email', async () => {
    const user = await createUser({ verified: false });
    const verifyToken = await createToken(user.id, 'verify_email');
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken })
      .expect(200);
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken })
      .expect(400);

    const expiredVerify = await createToken(
      user.id,
      'verify_email',
      new Date(Date.now() - 1000),
    );
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: expiredVerify })
      .expect(400);

    const admin = await createUser({ isAdmin: true });
    const boundEmail = 'bound@example.invalid';
    const boundToken = await createInvite(admin.id, { email: boundEmail });
    await register(boundToken, 'other@example.invalid').expect(400);
    await register(boundToken, 'BOUND@example.invalid').expect(201);

    const registered = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [boundEmail],
    );
    userIds.push(registered.rows[0].id);
    const storedInvite = await pool.query(
      'SELECT token_hash, used_at FROM invites WHERE token_hash = $1',
      [hashToken(boundToken)],
    );
    assert.ok(storedInvite.rows[0].used_at);
    assert.notEqual(storedInvite.rows[0].token_hash, boundToken);
    await register(boundToken, boundEmail).expect(400);

    const expiredToken = await createInvite(admin.id, {
      expiresAt: new Date(Date.now() - 1000),
    });
    await register(expiredToken).expect(400);

    const revokedToken = await createInvite(admin.id, { revoked: true });
    await register(revokedToken).expect(400);
  });

  test('tidak ada password_hash, token_hash, token mentah, atau password di respons dan log', async () => {
    const logCapture = captureConsole();
    try {
      const admin = await createUser({ isAdmin: true });
      const adminSession = await createSession(admin.id);
      const adminCookie = `vault_session=${adminSession.token}`;
      const inviteEmail = email('leak');

      const inviteResponse = await request(app)
        .post('/api/invites')
        .set('Cookie', adminCookie)
        .send({ email: inviteEmail })
        .expect(201);
      const inviteRendered = JSON.stringify(inviteResponse.body);
      assert.doesNotMatch(inviteRendered, /token_hash|password_hash|\$argon2/);
      assert.ok(!inviteResponse.body.invite.token_hash);
      const inviteToken = new URL(inviteResponse.body.inviteUrl).searchParams.get(
        'invite',
      );
      assert.ok(inviteToken);

      const registration = await register(inviteToken, inviteEmail).expect(201);
      const registrationRendered = JSON.stringify(registration.body);
      assert.ok(!registrationRendered.includes(inviteToken));
      assert.doesNotMatch(
        registrationRendered,
        /token_hash|password_hash|\$argon2/,
      );

      const registered = await pool.query(
        'SELECT id FROM users WHERE email = $1',
        [inviteEmail],
      );
      userIds.push(registered.rows[0].id);

      const { token: verifyToken } = tokenFromEmail(
        /Verifikasi/,
        /verify-email\?token=([^\s]+)/,
      );
      const verified = await request(app)
        .post('/api/auth/verify-email')
        .send({ token: verifyToken })
        .expect(200);
      assert.ok(!JSON.stringify(verified.body).includes(verifyToken));

      const forgot = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: inviteEmail })
        .expect(200);
      assert.ok(!JSON.stringify(forgot.body).includes(inviteEmail));
      const { token: resetToken } = tokenFromEmail(
        /Atur ulang/,
        /reset-password\?token=([^\s]+)/,
      );
      const reset = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: resetToken, password: NEW_PASSWORD })
        .expect(200);
      assert.ok(!JSON.stringify(reset.body).includes(resetToken));

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: inviteEmail, password: NEW_PASSWORD })
        .expect(200);
      const loginToken = decodeURIComponent(
        login.headers['set-cookie'][0].match(/^vault_session=([^;]+)/)[1],
      );
      assert.ok(!JSON.stringify(login.body).includes(loginToken));

      const me = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `vault_session=${loginToken}`)
        .expect(200);
      const meRendered = JSON.stringify(me.body);
      assert.doesNotMatch(meRendered, /password_hash|token_hash|\$argon2/);
      assert.ok(!meRendered.includes(loginToken));
      assert.ok(!meRendered.includes(adminSession.token));

      const invites = await request(app)
        .get('/api/invites')
        .set('Cookie', adminCookie)
        .expect(200);
      const invitesRendered = JSON.stringify(invites.body);
      assert.doesNotMatch(invitesRendered, /token_hash|password_hash|\$argon2/);
      assert.ok(!invitesRendered.includes(inviteToken));

      const invalidJson = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email":');
      assert.equal(invalidJson.status, 400);
      const invalidRendered = JSON.stringify(invalidJson.body);
      assert.doesNotMatch(invalidRendered, /stack|SELECT|INSERT|password_hash/);

      for (const response of [
        inviteResponse,
        registration,
        verified,
        forgot,
        reset,
        login,
        me,
        invites,
      ]) {
        const rendered = JSON.stringify(response.body);
        assert.doesNotMatch(rendered, /password_hash|token_hash|\$argon2/);
      }
      for (const message of getSentMessages()) {
        assert.doesNotMatch(
          JSON.stringify(message),
          /password_hash|token_hash|\$argon2/,
        );
      }

      const logText = logCapture.lines.join('\n');
      for (const secret of [
        PASSWORD,
        NEW_PASSWORD,
        inviteToken,
        verifyToken,
        resetToken,
        loginToken,
        adminSession.token,
        'password_hash',
        'token_hash',
        '$argon2',
        'vault_session=',
      ]) {
        assert.ok(
          !logText.includes(secret),
          `log tidak boleh memuat nilai sensitif: ${secret}`,
        );
      }
    } finally {
      logCapture.restore();
    }
  });

  test('request non-GET ke /api/* dengan Origin/Referer salah ditolak 403, same-origin berhasil', async () => {
    const user = await createUser();
    const session = await createSession(user.id);
    const cookie = `vault_session=${session.token}`;
    const attacker = 'https://attacker.invalid';

    const created = await request(app)
      .post('/api/items')
      .set('Origin', config.appBaseUrl)
      .set('Cookie', cookie)
      .send({
        title: 'Item aman',
        type: 'bookmark',
        content: 'https://example.invalid/item',
        tags: 'aman',
      })
      .expect(201);
    const itemId = created.body.id;

    const attempts = [
      request(app).post('/api/auth/login').set('Origin', attacker).send({
        email: user.email,
        password: PASSWORD,
      }),
      request(app)
        .post('/api/auth/forgot-password')
        .set('Origin', attacker)
        .send({ email: user.email }),
      request(app)
        .post('/api/auth/logout')
        .set('Origin', attacker)
        .set('Cookie', cookie),
      request(app)
        .post('/api/auth/register')
        .set('Origin', attacker)
        .send({}),
      request(app)
        .post('/api/items')
        .set('Origin', attacker)
        .set('Cookie', cookie)
        .send({
          title: 'Lintas origin',
          type: 'bookmark',
          content: 'https://evil.invalid',
          tags: '',
        }),
      request(app)
        .put(`/api/items/${itemId}`)
        .set('Origin', attacker)
        .set('Cookie', cookie)
        .send({
          title: 'Diubah lintas origin',
          type: 'bookmark',
          content: 'https://evil.invalid',
          tags: '',
        }),
      request(app)
        .patch(`/api/items/${itemId}`)
        .set('Referer', `${attacker}/serang`)
        .set('Cookie', cookie)
        .send({ favorite: true }),
      request(app)
        .delete(`/api/items/${itemId}`)
        .set('Origin', attacker)
        .set('Cookie', cookie),
      request(app)
        .post('/api/backup/import')
        .set('Origin', attacker)
        .set('Cookie', cookie)
        .send({ mode: 'replace', items: [] }),
      request(app)
        .post('/api/invites')
        .set('Origin', attacker)
        .send({}),
    ];

    for (const response of await Promise.all(attempts)) {
      assert.equal(response.status, 403);
      assert.equal(response.body.error, 'Permintaan lintas-origin ditolak.');
    }

    const item = await pool.query(
      'SELECT title, favorite, deleted_at FROM vault_items WHERE id = $1',
      [itemId],
    );
    assert.equal(item.rows[0].title, 'Item aman');
    assert.equal(item.rows[0].favorite, false);
    assert.equal(item.rows[0].deleted_at, null);

    const itemCount = await pool.query(
      'SELECT COUNT(*)::int AS total FROM vault_items WHERE user_id = $1',
      [user.id],
    );
    assert.equal(itemCount.rows[0].total, 1);

    await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200);
    const sessions = await pool.query(
      'SELECT COUNT(*)::int AS total FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(sessions.rows[0].total, 1);

    const sameOriginPatch = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Origin', config.appBaseUrl)
      .set('Cookie', cookie)
      .send({ favorite: true })
      .expect(200);
    assert.equal(sameOriginPatch.body.favorite, true);
  });
});
