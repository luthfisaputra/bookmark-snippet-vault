const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const app = require('../src/app');
const { pool } = require('./helpers/db');
const { hashPassword } = require('../src/auth/password');
const { createSession } = require('../src/auth/session');
const { generateAuthToken, hashToken } = require('../src/auth/tokens');
const { getSentMessages, clearSentMessages } = require('../src/auth/mailer');
const { resetRateLimits } = require('../src/rateLimit');

let userIds = [];
let sequence = 0;
const PASSWORD = 'security-test-password';

function email(prefix = 'security') {
  sequence += 1;
  return `${prefix}-${Date.now()}-${sequence}@bookmark-vault.invalid`;
}

async function createUser({ verified = true, password = PASSWORD } = {}) {
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, email_verified_at)
     VALUES ($1, $2, 'Security Test', $3) RETURNING id, email`,
    [email(), await hashPassword(password), verified ? new Date() : null],
  );
  userIds.push(result.rows[0].id);
  return result.rows[0];
}

async function createToken(userId, type, expiresAt = new Date(Date.now() + 60000)) {
  const token = generateAuthToken();
  await pool.query(
    'INSERT INTO auth_tokens (user_id, token_hash, type, expires_at) VALUES ($1, $2, $3, $4)',
    [userId, hashToken(token), type, expiresAt],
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

beforeEach(() => {
  userIds = [];
  clearSentMessages();
  resetRateLimits();
});

afterEach(async () => {
  if (userIds.length) {
    await pool.query('DELETE FROM users WHERE id = ANY($1::integer[])', [userIds]);
  }
  clearSentMessages();
  resetRateLimits();
});

after(() => pool.end());

describe('Audit keamanan auth E2E', () => {
  test('sesi kedaluwarsa, logout, dan origin asing ditolak', async () => {
    const user = await createUser();
    const expired = await createSession(user.id);
    await pool.query('UPDATE sessions SET expires_at = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE token_hash = $1', [expired.tokenHash]);
    await request(app).get('/api/auth/me').set('Cookie', `vault_session=${expired.token}`).expect(401);

    const active = await createSession(user.id);
    const cookie = `vault_session=${active.token}`;
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(200);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);

    await request(app).post('/api/auth/login').set('Origin', 'https://attacker.invalid')
      .send({ email: user.email, password: PASSWORD }).expect(403);
  });

  test('forgot dan resend generik, lalu rate limit semua endpoint mengirim 429 + Retry-After', async () => {
    const existing = await createUser({ verified: false });
    const forgotKnown = await request(app).post('/api/auth/forgot-password').send({ email: existing.email }).expect(200);
    const forgotUnknown = await request(app).post('/api/auth/forgot-password').send({ email: email() }).expect(200);
    assert.deepEqual(forgotKnown.body, forgotUnknown.body);
    const resendKnown = await request(app).post('/api/auth/resend-verification').send({ email: existing.email }).expect(200);
    const resendUnknown = await request(app).post('/api/auth/resend-verification').send({ email: email() }).expect(200);
    assert.deepEqual(resendKnown.body, resendUnknown.body);

    const checks = [
      async () => { for (let i = 0; i < 5; i++) await request(app).post('/api/auth/login').send({ email: 'limit-login@invalid.test', password: 'bad' }); return request(app).post('/api/auth/login').send({ email: 'limit-login@invalid.test', password: 'bad' }); },
      async () => { for (let i = 0; i < 3; i++) await request(app).post('/api/auth/forgot-password').send({ email: 'limit-forgot@invalid.test' }); return request(app).post('/api/auth/forgot-password').send({ email: 'limit-forgot@invalid.test' }); },
      async () => { for (let i = 0; i < 3; i++) await request(app).post('/api/auth/resend-verification').send({ email: 'limit-resend@invalid.test' }); return request(app).post('/api/auth/resend-verification').send({ email: 'limit-resend@invalid.test' }); },
      async () => { for (let i = 0; i < 10; i++) await request(app).post('/api/auth/register').send({}); return request(app).post('/api/auth/register').send({}); },
    ];
    for (const trigger of checks) {
      const response = await trigger();
      assert.equal(response.status, 429);
      assert.match(response.headers['retry-after'], /^\d+$/);
      assert.ok(Number(response.headers['retry-after']) > 0);
    }

    const auth = await createUser();
    const session = await createSession(auth.id);
    let preview;
    for (let i = 0; i < 21; i++) {
      preview = await request(app).get('/api/link-preview').set('Cookie', `vault_session=${session.token}`).query({ url: 'http://127.0.0.1' });
    }
    assert.equal(preview.status, 429);
    assert.ok(Number(preview.headers['retry-after']) > 0);
  });

  test('token verifikasi dan undangan kedaluwarsa, sekali pakai, serta undangan email-bound', async () => {
    const user = await createUser({ verified: false });
    const verify = await createToken(user.id, 'verify_email');
    await request(app).post('/api/auth/verify-email').send({ token: verify }).expect(200);
    await request(app).post('/api/auth/verify-email').send({ token: verify }).expect(400);

    const expiredVerify = await createToken(user.id, 'verify_email', new Date(Date.now() - 1000));
    await request(app).post('/api/auth/verify-email').send({ token: expiredVerify }).expect(400);

    const admin = await createUser();
    const boundToken = generateAuthToken();
    await pool.query('INSERT INTO invites (token_hash, email, created_by, expires_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL \'1 day\')', [hashToken(boundToken), 'bound@example.invalid', admin.id]);
    await register(boundToken, 'other@example.invalid').expect(400);
    await register(boundToken, 'BOUND@example.invalid').expect(201);
    const registered = await pool.query('SELECT id FROM users WHERE email = $1', ['bound@example.invalid']);
    userIds.push(registered.rows[0].id);
    await register(boundToken, 'bound@example.invalid').expect(400);

    const expiredToken = generateAuthToken();
    await pool.query('INSERT INTO invites (token_hash, created_by, expires_at) VALUES ($1, $2, CURRENT_TIMESTAMP - INTERVAL \'1 second\')', [hashToken(expiredToken), admin.id]);
    await register(expiredToken).expect(400);
  });

  test('produksi cookie Secure dan respons/log tidak mengekspos hash atau kredensial', async () => {
    const child = spawnSync(process.execPath, ['-e', `const { setSessionCookie } = require('./src/auth/cookies'); let value; setSessionCookie({ setHeader: (name, header) => { if (name === 'Set-Cookie') value = header; } }, 'opaque', 3600); process.stdout.write(value);`], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', APP_BASE_URL: 'https://vault.example', COOKIE_SECURE: 'true', MAIL_TRANSPORT: 'json', SESSION_TTL_DAYS: '30' },
    });
    assert.equal(child.status, 0, child.stderr);
    const cookie = child.stdout;
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Secure/);

    const user = await createUser();
    const session = await createSession(user.id);
    const response = await request(app).get('/api/auth/me').set('Cookie', `vault_session=${session.token}`).expect(200);
    const rendered = JSON.stringify(response.body);
    assert.doesNotMatch(rendered, /password_hash|token_hash|\$argon2/);
    assert.doesNotMatch(rendered, new RegExp(session.token));

    const captured = [];
    const original = console.error;
    console.error = (...args) => captured.push(args.join(' '));
    try {
      await request(app).post('/api/auth/forgot-password').send({ email: 'error-capture@example.invalid' });
    } finally {
      console.error = original;
    }
    assert.ok(captured.every((line) => !/password_hash|token_hash|\$argon2/.test(line)));
    assert.ok(getSentMessages().every((message) => !/password_hash|token_hash/.test(JSON.stringify(message))));
  });
});
