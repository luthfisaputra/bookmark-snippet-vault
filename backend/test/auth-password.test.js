const {
  test,
  describe,
  beforeEach,
  afterEach,
  after,
} = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const app = require('../src/app');
const { hashPassword, verifyPassword } = require('../src/auth/password');
const { createSession } = require('../src/auth/session');
const { generateAuthToken, hashToken } = require('../src/auth/tokens');
const { pool } = require('./helpers/db');
const { clearSentMessages, getSentMessages } = require('../src/auth/mailer');
const { resetRateLimits } = require('../src/rateLimit');

const CURRENT_PASSWORD = 'current-valid-password';
let user;
let sequence = 0;

test('passwords use the requested Argon2id parameters and verify safely', async () => {
  const password = CURRENT_PASSWORD;
  const passwordHash = await hashPassword(password);

  assert.match(passwordHash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.equal(await verifyPassword(passwordHash, password), true);
  assert.equal(await verifyPassword(passwordHash, 'wrong password'), false);
  assert.equal(await verifyPassword(null, password), false);
  await assert.rejects(hashPassword(123), TypeError);
});

function uniqueEmail() {
  sequence += 1;
  return `password-test-${Date.now()}-${sequence}@bookmark-vault.invalid`;
}

async function createUser() {
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, email_verified_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     RETURNING id, email`,
    [uniqueEmail(), await hashPassword(CURRENT_PASSWORD), 'Password Test'],
  );
  user = result.rows[0];
  return user;
}

async function createResetToken(expiresAt = new Date(Date.now() + 60 * 60 * 1000)) {
  const token = generateAuthToken();
  await pool.query(
    `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
     VALUES ($1, $2, 'reset_password', $3)`,
    [user.id, hashToken(token), expiresAt],
  );
  return token;
}

function resetTokenFromEmail(message) {
  const url = message.text.match(/https:\/\/vault\.example\/reset-password\?token=[^\s]+/);
  assert.ok(url, 'reset email should contain the configured app URL');
  return new URL(url[0]).searchParams.get('token');
}

beforeEach(async () => {
  user = null;
  clearSentMessages();
  resetRateLimits();
  await createUser();
});

afterEach(async () => {
  if (user) {
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
    user = null;
  }
  clearSentMessages();
  resetRateLimits();
});

after(() => pool.end());

describe('Password recovery and change', () => {
  test('forgot-password responds identically whether the email exists or not', async () => {
    const [known, unknown] = await Promise.all([
      request(app)
        .post('/api/auth/forgot-password')
        .send({ email: user.email })
        .expect(200),
      request(app)
        .post('/api/auth/forgot-password')
        .send({ email: uniqueEmail() })
        .expect(200),
    ]);

    assert.deepEqual(known.body, unknown.body);
    assert.equal(getSentMessages().length, 1);
    assert.equal(getSentMessages()[0].to, user.email);
    const token = resetTokenFromEmail(getSentMessages()[0]);
    const result = await pool.query(
      `SELECT token_hash, expires_at
       FROM auth_tokens
       WHERE user_id = $1 AND type = 'reset_password'`,
      [user.id],
    );
    assert.equal(result.rows[0].token_hash, hashToken(token));
    const remainingMs = new Date(result.rows[0].expires_at).getTime() - Date.now();
    assert.ok(remainingMs > 60 * 60 * 1000 - 5000);
    assert.ok(remainingMs <= 60 * 60 * 1000);
  });

  test('forgot-password rate-limits email without changing its generic response', async () => {
    const responses = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      responses.push(
        await request(app)
          .post('/api/auth/forgot-password')
          .send({ email: user.email })
          .expect(200),
      );
    }

    assert.ok(responses.every((response) => response.body.message === responses[0].body.message));
    const limited = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: user.email })
      .expect(429);
    assert.ok(Number(limited.headers['retry-after']) > 0);
    assert.equal(getSentMessages().length, 3);
  });

  test('reset-password consumes the token once, updates the hash, and revokes every session', async () => {
    const token = await createResetToken();
    const sessions = await Promise.all([
      createSession(user.id),
      createSession(user.id),
    ]);

    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'new-valid-password' })
      .expect(200);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'another-valid-password' })
      .expect(400);

    const [updatedUser, usedToken, remainingSessions] = await Promise.all([
      pool.query('SELECT password_hash FROM users WHERE id = $1', [user.id]),
      pool.query(
        `SELECT used_at FROM auth_tokens
         WHERE token_hash = $1 AND type = 'reset_password'`,
        [hashToken(token)],
      ),
      pool.query('SELECT id FROM sessions WHERE user_id = $1', [user.id]),
    ]);
    assert.match(updatedUser.rows[0].password_hash, /^\$argon2id\$/);
    assert.equal(
      await verifyPassword(updatedUser.rows[0].password_hash, 'new-valid-password'),
      true,
    );
    assert.ok(usedToken.rows[0].used_at);
    assert.equal(remainingSessions.rowCount, 0);
    assert.equal(sessions.length, 2);
  });

  test('reset-password rejects an expired token', async () => {
    const token = await createResetToken(new Date(Date.now() - 1000));

    const response = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'new-valid-password' })
      .expect(400);

    assert.deepEqual(response.body, {
      error: 'Token reset tidak valid atau kedaluwarsa.',
    });
    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [
      user.id,
    ]);
    assert.equal(await verifyPassword(result.rows[0].password_hash, CURRENT_PASSWORD), true);
  });

  test('change-password rejects a wrong current password and revokes only other sessions', async () => {
    const [currentSession, otherSession] = await Promise.all([
      createSession(user.id),
      createSession(user.id),
    ]);
    const endpoint = (currentPassword) =>
      request(app)
        .post('/api/auth/change-password')
        .set('Cookie', `vault_session=${currentSession.token}`)
        .send({
          currentPassword,
          newPassword: 'new-valid-password',
        });

    await endpoint('wrong-current-password').expect(401);
    let sessions = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(sessions.rowCount, 2);

    await endpoint(CURRENT_PASSWORD).expect(200);
    sessions = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.deepEqual(sessions.rows.map((row) => row.token_hash), [
      currentSession.tokenHash,
    ]);
    assert.notEqual(otherSession.tokenHash, currentSession.tokenHash);

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [
      user.id,
    ]);
    assert.match(result.rows[0].password_hash, /^\$argon2id\$/);
    assert.equal(await verifyPassword(result.rows[0].password_hash, 'new-valid-password'), true);
  });
});
