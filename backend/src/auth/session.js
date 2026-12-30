const config = require('../config');
const { pool } = require('../db');
const { generateToken, hashToken } = require('./tokens');

const LAST_SEEN_INTERVAL_MINUTES = 5;

async function createSession(userId) {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000,
  );

  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt],
  );

  return { token, tokenHash, expiresAt };
}

async function findUserBySession(token) {
  const tokenHash = hashToken(token);
  const result = await pool.query(
    `WITH touched_session AS (
       UPDATE sessions
       SET last_seen_at = CURRENT_TIMESTAMP
       WHERE token_hash = $1
         AND expires_at > CURRENT_TIMESTAMP
         AND last_seen_at <= CURRENT_TIMESTAMP - ($2 * INTERVAL '1 minute')
     )
     SELECT users.id, users.email, users.display_name, users.is_admin,
            users.email_verified_at, sessions.token_hash
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1
       AND sessions.expires_at > CURRENT_TIMESTAMP`,
    [tokenHash, LAST_SEEN_INTERVAL_MINUTES],
  );

  return result.rows[0] || null;
}

async function revokeSession(token) {
  const result = await pool.query('DELETE FROM sessions WHERE token_hash = $1', [
    hashToken(token),
  ]);
  return result.rowCount;
}

async function revokeUserSessions(userId, { exceptToken } = {}) {
  if (exceptToken) {
    const result = await pool.query(
      'DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2',
      [userId, hashToken(exceptToken)],
    );
    return result.rowCount;
  }

  const result = await pool.query('DELETE FROM sessions WHERE user_id = $1', [
    userId,
  ]);
  return result.rowCount;
}

async function deleteExpiredSessions() {
  const result = await pool.query(
    'DELETE FROM sessions WHERE expires_at <= CURRENT_TIMESTAMP',
  );
  return result.rowCount;
}

async function deleteExpiredAuthTokens() {
  const result = await pool.query(
    'DELETE FROM auth_tokens WHERE expires_at <= CURRENT_TIMESTAMP',
  );
  return result.rowCount;
}

async function cleanupExpiredAuthData() {
  const [sessions, tokens] = await Promise.all([
    deleteExpiredSessions(),
    deleteExpiredAuthTokens(),
  ]);
  return { sessions, tokens };
}

module.exports = {
  createSession,
  findUserBySession,
  revokeSession,
  revokeUserSessions,
  deleteExpiredSessions,
  deleteExpiredAuthTokens,
  cleanupExpiredAuthData,
};
