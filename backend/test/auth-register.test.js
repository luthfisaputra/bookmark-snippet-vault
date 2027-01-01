const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const app = require('../src/app');
const { pool } = require('./helpers/db');
const {
  getSentMessages,
  clearSentMessages,
} = require('../src/auth/mailer');
const { hashToken } = require('../src/auth/tokens');

let adminId;
let userIds = [];
let inviteIds = [];
let sequence = 0;

function uniqueEmail() {
  sequence += 1;
  return `register-test-${Date.now()}-${sequence}@bookmark-vault.invalid`;
}

async function createUser(email, verified = false) {
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, email_verified_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [
      email,
      'test-password-hash',
      'Register Test',
      verified ? new Date() : null,
    ],
  );
  userIds.push(result.rows[0].id);
  return result.rows[0].id;
}

async function createInvite({ email = null, status = 'pending' } = {}) {
  const token = `register-invite-${Date.now()}-${sequence}-${Math.random()}`;
  const result = await pool.query(
    `INSERT INTO invites (token_hash, email, created_by, expires_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '7 days')
     RETURNING id`,
    [hashToken(token), email, adminId],
  );
  const id = result.rows[0].id;
  inviteIds.push(id);

  if (status === 'used') {
    await pool.query(
      'UPDATE invites SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id],
    );
  } else if (status === 'expired') {
    await pool.query(
      "UPDATE invites SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE id = $1",
      [id],
    );
  } else if (status === 'revoked') {
    await pool.query(
      'UPDATE invites SET revoked_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id],
    );
  }

  return { id, token };
}

function register(token, email, overrides = {}) {
  return request(app)
    .post('/api/auth/register')
    .send({
      token,
      email,
      password: 'valid-test-password',
      displayName: 'Register Test',
      ...overrides,
    });
}

function verificationTokenFromEmail(message) {
  const match = message.text.match(/https:\/\/vault\.example\/verify-email\?token=([^\s]+)/);
  assert.ok(match, 'verification email should contain the configured app URL');
  return decodeURIComponent(match[1]);
}

beforeEach(async () => {
  const result = await pool.query(
    'SELECT id FROM users WHERE is_admin = true ORDER BY id LIMIT 1',
  );
  adminId = result.rows[0].id;
  userIds = [];
  inviteIds = [];
  clearSentMessages();
});

afterEach(async () => {
  if (inviteIds.length > 0) {
    await pool.query('DELETE FROM invites WHERE id = ANY($1::integer[])', [
      inviteIds,
    ]);
  }
  if (userIds.length > 0) {
    await pool.query('DELETE FROM users WHERE id = ANY($1::integer[])', [
      userIds,
    ]);
  }
});

after(() => pool.end());

describe('Registrasi dan verifikasi email', () => {
  test('membuat akun belum terverifikasi dan mengirim token 24 jam tanpa membocorkannya', async () => {
    const email = uniqueEmail();
    const invite = await createInvite({ email: email.toUpperCase() });
    const response = await register(invite.token, email.toUpperCase()).expect(
      201,
    );

    assert.deepEqual(response.body, {
      message: 'Akun dibuat. Silakan verifikasi email Anda.',
    });
    assert.equal(JSON.stringify(response.body).includes(invite.token), false);
    assert.equal(getSentMessages().length, 1);
    assert.equal(getSentMessages()[0].to, email);

    const verificationToken = verificationTokenFromEmail(getSentMessages()[0]);
    const [userResult, inviteResult, tokenResult] = await Promise.all([
      pool.query(
        'SELECT id, email, email_verified_at FROM users WHERE email = $1',
        [email],
      ),
      pool.query('SELECT used_at FROM invites WHERE id = $1', [invite.id]),
      pool.query(
        `SELECT user_id, token_hash, expires_at
         FROM auth_tokens
         WHERE user_id = (SELECT id FROM users WHERE email = $1)
           AND type = 'verify_email'`,
        [email],
      ),
    ]);
    const user = userResult.rows[0];
    userIds.push(user.id);
    assert.equal(user.email_verified_at, null);
    assert.ok(inviteResult.rows[0].used_at);
    assert.equal(tokenResult.rows[0].token_hash, hashToken(verificationToken));
    assert.notEqual(tokenResult.rows[0].token_hash, verificationToken);
    const remainingMs =
      new Date(tokenResult.rows[0].expires_at).getTime() - Date.now();
    assert.ok(remainingMs > 24 * 60 * 60 * 1000 - 5000);
    assert.ok(remainingMs <= 24 * 60 * 60 * 1000);
  });

  test('menolak undangan kedaluwarsa, terpakai, dan dicabut', async () => {
    for (const status of ['expired', 'used', 'revoked']) {
      const invite = await createInvite({ status });
      await register(invite.token, uniqueEmail()).expect(400);
    }
  });

  test('menolak email undangan yang tidak cocok dan email duplikat', async () => {
    const boundEmail = uniqueEmail();
    const invite = await createInvite({ email: boundEmail });
    await register(invite.token, uniqueEmail()).expect(400);

    const duplicateEmail = uniqueEmail();
    await createUser(duplicateEmail);
    const duplicateInvite = await createInvite({ email: duplicateEmail });
    await register(duplicateInvite.token, duplicateEmail.toUpperCase()).expect(
      400,
    );
  });

  test('menolak kata sandi lemah tanpa memakai undangan', async () => {
    const invite = await createInvite();
    await register(invite.token, uniqueEmail(), { password: 'weak' }).expect(
      400,
    );

    const result = await pool.query(
      'SELECT used_at FROM invites WHERE id = $1',
      [invite.id],
    );
    assert.equal(result.rows[0].used_at, null);
    assert.equal(getSentMessages().length, 0);
  });

  test('verifikasi hanya dapat dipakai sekali dan menghapus token verifikasi lain', async () => {
    const email = uniqueEmail();
    const invite = await createInvite();
    await register(invite.token, email).expect(201);
    const verificationToken = verificationTokenFromEmail(getSentMessages()[0]);
    const user = await pool.query('SELECT id FROM users WHERE email = $1', [
      email,
    ]);
    userIds.push(user.rows[0].id);
    await pool.query(
      `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
       VALUES ($1, $2, 'verify_email', CURRENT_TIMESTAMP + INTERVAL '24 hours')`,
      [user.rows[0].id, hashToken('another-verification-token')],
    );

    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verificationToken })
      .expect(200);
    const [verified, tokens] = await Promise.all([
      pool.query(
        'SELECT email_verified_at FROM users WHERE id = $1',
        [user.rows[0].id],
      ),
      pool.query(
        `SELECT id, used_at
         FROM auth_tokens
         WHERE user_id = $1 AND type = 'verify_email'`,
        [user.rows[0].id],
      ),
    ]);
    assert.ok(verified.rows[0].email_verified_at);
    assert.equal(tokens.rowCount, 1);
    assert.ok(tokens.rows[0].used_at);

    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verificationToken })
      .expect(400);
  });

  test('menolak token verifikasi kedaluwarsa', async () => {
    const email = uniqueEmail();
    const invite = await createInvite();
    await register(invite.token, email).expect(201);
    const verificationToken = verificationTokenFromEmail(getSentMessages()[0]);
    const tokenHash = hashToken(verificationToken);
    const user = await pool.query('SELECT id FROM users WHERE email = $1', [
      email,
    ]);
    userIds.push(user.rows[0].id);
    await pool.query(
      `UPDATE auth_tokens
       SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second'
       WHERE token_hash = $1`,
      [tokenHash],
    );

    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verificationToken })
      .expect(400);
  });

  test('resend selalu generik dan hanya mengirim untuk akun belum terverifikasi', async () => {
    const unverifiedEmail = uniqueEmail();
    const verifiedEmail = uniqueEmail();
    await createUser(unverifiedEmail);
    await createUser(verifiedEmail, true);

    const responses = await Promise.all([
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: unverifiedEmail })
        .expect(200),
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: verifiedEmail })
        .expect(200),
      request(app)
        .post('/api/auth/resend-verification')
        .send({ email: uniqueEmail() })
        .expect(200),
    ]);
    assert.deepEqual(responses[0].body, responses[1].body);
    assert.deepEqual(responses[1].body, responses[2].body);
    assert.equal(getSentMessages().length, 1);
    assert.equal(getSentMessages()[0].to, unverifiedEmail);
    verificationTokenFromEmail(getSentMessages()[0]);
  });

  test('resend membatasi pengiriman per alamat email', async () => {
    const email = uniqueEmail();
    await createUser(email);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(app)
        .post('/api/auth/resend-verification')
        .send({ email })
        .expect(200);
    }
    const limited = await request(app)
      .post('/api/auth/resend-verification')
      .send({ email })
      .expect(429);
    assert.ok(Number(limited.headers['retry-after']) > 0);
    assert.equal(getSentMessages().length, 3);
  });
});
