const express = require('express');
const {
  clearSessionCookie,
  getCookie,
  SESSION_COOKIE_NAME,
} = require('../auth/cookies');
const { revokeSession } = require('../auth/session');
const { pool } = require('../db');
const { generateAuthToken, hashToken } = require('../auth/tokens');
const {
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isValidDisplayName,
  cleanDisplayName,
} = require('../auth/validate');
const { hashPassword } = require('../auth/password');
const { sendVerificationEmail } = require('../auth/mailer');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();
const resendLimits = new Map();
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_EMAIL_LIMIT = 3;
const RESEND_IP_LIMIT = 10;

function takeResendLimit(key, limit) {
  const now = Date.now();
  for (const [entryKey, entry] of resendLimits) {
    if (entry.resetAt <= now) {
      resendLimits.delete(entryKey);
    }
  }

  const entry = resendLimits.get(key);
  if (entry && entry.count >= limit) {
    return false;
  }

  if (entry) {
    entry.count += 1;
  } else {
    if (resendLimits.size >= 10000) {
      resendLimits.delete(resendLimits.keys().next().value);
    }
    resendLimits.set(key, { count: 1, resetAt: now + RESEND_WINDOW_MS });
  }
  return true;
}

function genericResendResponse(res) {
  return res.status(200).json({
    message: 'Jika akun dapat diverifikasi, tautan verifikasi akan dikirim.',
  });
}

async function rollback(client) {
  try {
    await client.query('ROLLBACK');
  } catch (error) {
    console.error('Failed to roll back auth transaction:', error);
  }
}

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/register', async (req, res) => {
  const body = req.body;
  if (
    body === null ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    typeof body.token !== 'string' ||
    body.token.length === 0 ||
    body.token.length > 128
  ) {
    return res.status(400).json({ error: 'Data pendaftaran tidak valid.' });
  }

  const email = normalizeEmail(body.email);
  const displayName = cleanDisplayName(body.displayName);
  if (
    !isValidEmail(email) ||
    !isValidPassword(body.password) ||
    !isValidDisplayName(displayName)
  ) {
    return res.status(400).json({ error: 'Data pendaftaran tidak valid.' });
  }

  const inviteHash = hashToken(body.token);
  const inviteResult = await pool.query(
    `SELECT id, email, used_at, revoked_at, expires_at
     FROM invites
     WHERE token_hash = $1`,
    [inviteHash],
  );
  const invite = inviteResult.rows[0];
  if (
    !invite ||
    invite.used_at ||
    invite.revoked_at ||
    new Date(invite.expires_at).getTime() <= Date.now()
  ) {
    return res.status(400).json({
      error: 'Undangan tidak valid atau sudah tidak berlaku.',
    });
  }
  if (invite.email && normalizeEmail(invite.email) !== email) {
    return res.status(400).json({
      error: 'Email tidak cocok dengan undangan.',
    });
  }

  const passwordHash = await hashPassword(body.password);
  const verifyToken = generateAuthToken();
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;

    const lockedInvite = await client.query(
      `SELECT id, email, used_at, revoked_at, expires_at
       FROM invites
       WHERE token_hash = $1
       FOR UPDATE`,
      [inviteHash],
    );
    const currentInvite = lockedInvite.rows[0];
    if (
      !currentInvite ||
      currentInvite.used_at ||
      currentInvite.revoked_at ||
      new Date(currentInvite.expires_at).getTime() <= Date.now()
    ) {
      await rollback(client);
      transactionStarted = false;
      return res.status(400).json({
        error: 'Undangan tidak valid atau sudah tidak berlaku.',
      });
    }
    if (currentInvite.email && normalizeEmail(currentInvite.email) !== email) {
      await rollback(client);
      transactionStarted = false;
      return res.status(400).json({ error: 'Email tidak cocok dengan undangan.' });
    }

    const userResult = await client.query(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [email, passwordHash, displayName],
    );
    if (userResult.rowCount === 0) {
      await rollback(client);
      transactionStarted = false;
      return res.status(400).json({ error: 'Email sudah terdaftar.' });
    }
    const userId = userResult.rows[0].id;

    await client.query(
      `UPDATE invites
       SET used_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [currentInvite.id],
    );
    await client.query(
      `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
       VALUES ($1, $2, 'verify_email', CURRENT_TIMESTAMP + INTERVAL '24 hours')`,
      [userId, hashToken(verifyToken)],
    );

    await sendVerificationEmail({ to: email, token: verifyToken });
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      await rollback(client);
    }
    throw error;
  } finally {
    client?.release();
  }

  return res.status(201).json({
    message: 'Akun dibuat. Silakan verifikasi email Anda.',
  });
});

router.post('/verify-email', async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== 'string' || token.length === 0 || token.length > 128) {
    return res.status(400).json({ error: 'Token verifikasi tidak valid.' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await client.query(
      `SELECT id, user_id, expires_at, used_at
       FROM auth_tokens
       WHERE token_hash = $1 AND type = 'verify_email'
       FOR UPDATE`,
      [hashToken(token)],
    );
    const authToken = result.rows[0];
    if (
      !authToken ||
      authToken.used_at ||
      new Date(authToken.expires_at).getTime() <= Date.now()
    ) {
      await rollback(client);
      transactionStarted = false;
      return res.status(400).json({
        error: 'Token verifikasi tidak valid atau kedaluwarsa.',
      });
    }

    await client.query(
      'UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = $1',
      [authToken.user_id],
    );
    await client.query(
      'UPDATE auth_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [authToken.id],
    );
    await client.query(
      `DELETE FROM auth_tokens
       WHERE user_id = $1
         AND type = 'verify_email'
         AND id <> $2`,
      [authToken.user_id, authToken.id],
    );
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      await rollback(client);
    }
    throw error;
  } finally {
    client?.release();
  }

  return res.json({ message: 'Email berhasil diverifikasi.' });
});

router.post('/resend-verification', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const ipAllowed = takeResendLimit(`ip:${ip}`, RESEND_IP_LIMIT);
  const emailAllowed = takeResendLimit(`email:${email}`, RESEND_EMAIL_LIMIT);
  if (!ipAllowed || !emailAllowed || !isValidEmail(email)) {
    return genericResendResponse(res);
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await client.query(
      `SELECT id
       FROM users
       WHERE email = $1 AND email_verified_at IS NULL
       FOR UPDATE`,
      [email],
    );
    const user = result.rows[0];
    if (user) {
      const token = generateAuthToken();
      await client.query(
        `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
         VALUES ($1, $2, 'verify_email', CURRENT_TIMESTAMP + INTERVAL '24 hours')`,
        [user.id, hashToken(token)],
      );
      await sendVerificationEmail({ to: email, token });
    }
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      await rollback(client);
    }
    console.error('Failed to resend verification email:', error);
  } finally {
    client?.release();
  }

  return genericResendResponse(res);
});

router.post('/logout', async (req, res) => {
  const token = getCookie(req, SESSION_COOKIE_NAME);
  if (token) {
    await revokeSession(token);
  }

  clearSessionCookie(res);
  res.json({ message: 'Berhasil keluar.' });
});

module.exports = router;
