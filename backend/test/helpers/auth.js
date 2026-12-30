const request = require('supertest');

const { pool } = require('./db');
const { createSession } = require('../../src/auth/session');
const { SESSION_COOKIE_NAME } = require('../../src/auth/cookies');

let userSequence = 0;

async function createUser({ isAdmin = false } = {}) {
  userSequence += 1;
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, is_admin)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, display_name, is_admin, email_verified_at`,
    [
      `items-test-${Date.now()}-${userSequence}@bookmark-vault.invalid`,
      'test-password-hash',
      isAdmin ? 'Test Admin' : 'Test User',
      isAdmin,
    ],
  );
  return result.rows[0];
}

async function createAdmin() {
  return createUser({ isAdmin: true });
}

async function login(app, user) {
  const session = await createSession(user.id);
  const client = request.agent(app);
  client.set(
    'Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(session.token)}`,
  );
  return { client, session };
}

async function createAuthenticatedUser(app, options) {
  const user = await createUser(options);
  const { client, session } = await login(app, user);
  return { user, client, session };
}

async function deleteUser(userId) {
  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
}

module.exports = {
  createUser,
  createAdmin,
  login,
  createAuthenticatedUser,
  deleteUser,
};
