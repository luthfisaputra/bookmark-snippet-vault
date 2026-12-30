const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const app = require('../src/app');
const config = require('../src/config');
const { hashPassword } = require('../src/auth/password');
const { createSession, findUserBySession } = require('../src/auth/session');
const { pool } = require('./helpers/db');
const { resetRateLimits } = require('../src/rateLimit');

const PASSWORD = 'valid-login-password';
let userIds = [];
let sequence = 0;

function uniqueEmail(prefix = 'login-test') {
  sequence += 1;
  return `${prefix}-${Date.now()}-${sequence}@bookmark-vault.invalid`;
}

async function createUser({ verified = true } = {}) {
  const email = uniqueEmail();
  const passwordHash = await hashPassword(PASSWORD);
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, email_verified_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email`,
    [email, passwordHash, 'Login Test', verified ? new Date() : null],
  );
  userIds.push(result.rows[0].id);
  return result.rows[0];
}

beforeEach(() => {
  userIds = [];
  resetRateLimits();
});

afterEach(async () => {
  if (userIds.length > 0) {
    await pool.query('DELETE FROM users WHERE id = ANY($1::integer[])', [
      userIds,
    ]);
  }
  resetRateLimits();
});

after(() => pool.end());

describe('Login', () => {
  test('creates a new session cookie and revokes the prior cookie session', async () => {
    const user = await createUser();
    const oldSession = await createSession(user.id);

    const response = await request(app)
      .post('/api/auth/login')
      .set('Cookie', `vault_session=${oldSession.token}`)
      .send({ email: user.email.toUpperCase(), password: PASSWORD })
      .expect(200);

    assert.deepEqual(response.body, { message: 'Berhasil masuk.' });
    const [cookie] = response.headers['set-cookie'];
    assert.match(cookie, /^vault_session=[^;]+;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Max-Age=/);
    assert.equal(cookie.includes('Secure'), config.cookieSecure);
    assert.equal(await findUserBySession(oldSession.token), null);

    const token = decodeURIComponent(cookie.match(/^vault_session=([^;]+)/)[1]);
    assert.ok(await findUserBySession(token));
    const sessions = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(sessions.rowCount, 1);
  });

  test('returns the same generic error for an unknown email and a wrong password', async () => {
    const user = await createUser();
    const knownEmailResponse = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'incorrect-password' })
      .expect(401);
    const unknownEmailResponse = await request(app)
      .post('/api/auth/login')
      .send({ email: uniqueEmail(), password: 'incorrect-password' })
      .expect(401);

    assert.deepEqual(knownEmailResponse.body, {
      error: 'Email atau kata sandi salah.',
    });
    assert.deepEqual(unknownEmailResponse.body, knownEmailResponse.body);
  });

  test('rejects an account that has not verified its email', async () => {
    const user = await createUser({ verified: false });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(403);

    assert.deepEqual(response.body, {
      error: 'Silakan verifikasi email Anda sebelum masuk.',
    });
  });

  test('limits failed attempts per IP and email with Retry-After', async () => {
    const email = uniqueEmail();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'incorrect-password' })
        .expect(401);
    }

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'incorrect-password' })
      .expect(429);
    assert.match(response.headers['retry-after'], /^\d+$/);
    assert.ok(Number(response.headers['retry-after']) > 0);
    assert.equal(typeof response.body.error, 'string');
  });

  test('limits failed attempts by IP across different email addresses', async () => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await request(app)
        .post('/api/auth/login')
        .send({ email: uniqueEmail(), password: 'incorrect-password' })
        .expect(401);
    }

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: uniqueEmail(), password: 'incorrect-password' })
      .expect(429);
    assert.ok(Number(response.headers['retry-after']) > 0);
  });
});
