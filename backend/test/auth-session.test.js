const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const config = require('../src/config');
const { pool } = require('./helpers/db');
const { setSessionCookie } = require('../src/auth/cookies');
const {
  createSession,
  deleteExpiredSessions,
  findUserBySession,
  revokeSession,
  revokeUserSessions,
} = require('../src/auth/session');

let user;
let userSequence = 0;

async function createUser() {
  userSequence += 1;
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id, email, display_name, is_admin, email_verified_at`,
    [
      `session-test-${Date.now()}-${userSequence}@bookmark-vault.invalid`,
      'test-password-hash',
      'Session Test',
    ],
  );
  return result.rows[0];
}

async function createTestSession() {
  const session = await createSession(user.id);
  return session;
}

function withSession(token) {
  return request(app)
    .get('/api/auth/me')
    .set('Cookie', `vault_session=${token}`);
}

beforeEach(async () => {
  user = await createUser();
});

afterEach(async () => {
  if (user) {
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
    user = null;
  }
});

after(() => pool.end());

describe('Session API', () => {
  test('valid session returns user data without password_hash', async () => {
    const session = await createTestSession();
    const foundUser = await findUserBySession(session.token);
    assert.equal(foundUser.token_hash, session.tokenHash);

    const response = await withSession(session.token).expect(200);
    assert.deepEqual(response.body.user, user);
    assert.equal(Object.hasOwn(response.body.user, 'password_hash'), false);
    assert.equal(session.expiresAt.getTime() > Date.now(), true);

    const sessions = await pool.query(
      'SELECT token_hash, expires_at FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.equal(sessions.rowCount, 1);
    assert.equal(sessions.rows[0].token_hash, session.tokenHash);
  });

  test('expired and revoked sessions are rejected', async () => {
    const expired = await createTestSession();
    await pool.query(
      'UPDATE sessions SET expires_at = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE token_hash = $1',
      [expired.tokenHash],
    );
    await withSession(expired.token).expect(401);

    const revoked = await createTestSession();
    assert.equal(await revokeSession(revoked.token), 1);
    const response = await withSession(revoked.token).expect(401);
    assert.deepEqual(response.body, { error: 'Autentikasi diperlukan.' });
  });

  test('session management can preserve one session and delete expired sessions', async () => {
    const retained = await createTestSession();
    const revoked = await createTestSession();
    assert.equal(
      await revokeUserSessions(user.id, { exceptToken: retained.token }),
      1,
    );
    assert.equal(await findUserBySession(retained.token) !== null, true);
    assert.equal(await findUserBySession(revoked.token), null);

    const expired = await createTestSession();
    await pool.query(
      'UPDATE sessions SET expires_at = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE token_hash = $1',
      [expired.tokenHash],
    );
    assert.equal(await deleteExpiredSessions(), 1);
    assert.equal(await findUserBySession(expired.token), null);
    assert.equal(await findUserBySession(retained.token) !== null, true);
  });

  test('logout revokes the session and clears its cookie', async () => {
    const session = await createTestSession();
    const response = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `vault_session=${session.token}`)
      .expect(200);

    const [cookie] = response.headers['set-cookie'];
    assert.match(cookie, /^vault_session=;/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Max-Age=0/);
    assert.equal(cookie.includes('Secure'), config.cookieSecure);
    assert.equal(await findUserBySession(session.token), null);
    await withSession(session.token).expect(401);
  });

  test('session cookies are HttpOnly and SameSite=Lax', () => {
    const headers = {};
    setSessionCookie(
      { setHeader: (name, value) => (headers[name] = value) },
      'opaque-token',
    );

    assert.match(headers['Set-Cookie'], /HttpOnly/);
    assert.match(headers['Set-Cookie'], /SameSite=Lax/);
  });
});
