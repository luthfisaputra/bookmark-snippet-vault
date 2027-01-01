const express = require('express');
const {
  clearSessionCookie,
  getCookie,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} = require('../auth/cookies');
const {
  createSession,
  revokeSession,
} = require('../auth/session');
const { pool } = require('../db');
const { generateAuthToken, hashToken } = require('../auth/tokens');
const {
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isValidDisplayName,
  cleanDisplayName,
} = require('../auth/validate');
const { hashPassword, verifyPassword } = require('../auth/password');
const {
  sendPasswordResetEmail,
  sendVerificationEmail,
} = require('../auth/mailer');
const { requireAuth } = require('../middleware/requireAuth');
const { rateLimit } = require('../rateLimit');

const router = express.Router();
const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_EMAIL_LIMIT = 3;
const RESEND_IP_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_EMAIL_LIMIT = 5;
const LOGIN_IP_LIMIT = 20;
const RESET_WINDOW_MS = 60 * 60 * 1000;
const RESET_EMAIL_LIMIT = 3;
const RESET_IP_LIMIT = 10;
const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const REGISTER_IP_LIMIT = 10;

function genericResendResponse(res) {
  return res.status(200).json({
    message: 'Jika akun dapat diverifikasi, tautan verifikasi akan dikirim.',
  });
}

function genericForgotResponse(res) {
  return res.status(200).json({
    message:
      'Jika email terdaftar, instruksi untuk mengatur ulang kata sandi akan dikirim.',
  });
}

function requestIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function failedLogin(res, emailKey, ipKey) {
  if (!rateLimit(emailKey, LOGIN_EMAIL_LIMIT, LOGIN_WINDOW_MS, res)) {
    return;
  }
  if (!rateLimit(ipKey, LOGIN_IP_LIMIT, LOGIN_WINDOW_MS, res)) {
    return;
  }
  return res.status(401).json({ error: 'Email atau kata sandi salah.' });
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

router.post('/login', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const ip = requestIp(req);
  const emailKey = `login:email:${ip}:${email.slice(0, 254)}`;
  const ipKey = `login:ip:${ip}`;

  if (
    !rateLimit(emailKey, LOGIN_EMAIL_LIMIT, LOGIN_WINDOW_MS, res, {
      consume: false,
    }) ||
    !rateLimit(ipKey, LOGIN_IP_LIMIT, LOGIN_WINDOW_MS, res, {
      consume: false,
    })
  ) {
    return;
  }

  if (!isValidEmail(email) || typeof password !== 'string') {
    return failedLogin(res, emailKey, ipKey);
  }

  const result = await pool.query(
    `SELECT id, password_hash, email_verified_at
     FROM users
     WHERE email = $1`,
    [email],
  );
  const user = result.rows[0];
  if (!user) {
    return failedLogin(res, emailKey, ipKey);
  }
  // Verifikasi password lebih dulu agar status akun belum terverifikasi tidak
  // dapat dienumerasi tanpa mengetahui kredensial yang benar.
  if (!(await verifyPassword(user.password_hash, password))) {
    return failedLogin(res, emailKey, ipKey);
  }
  if (!user.email_verified_at) {
    return res.status(403).json({
      error: 'Silakan verifikasi email Anda sebelum masuk.',
    });
  }

  const oldSessionToken = getCookie(req, SESSION_COOKIE_NAME);
  const session = await createSession(user.id);
  if (oldSessionToken) {
    await revokeSession(oldSessionToken);
  }
  setSessionCookie(res, session.token);
  return res.json({ message: 'Berhasil masuk.' });
});

router.post('/forgot-password', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const ip = requestIp(req);
  const ipAllowed = rateLimit(`reset:ip:${ip}`, RESET_IP_LIMIT, RESET_WINDOW_MS, res);
  const emailAllowed = rateLimit(
    `reset:email:${ip}:${email.slice(0, 254)}`,
    RESET_EMAIL_LIMIT,
    RESET_WINDOW_MS,
    res,
  );
  if (!ipAllowed || !emailAllowed) {
    return;
  }
  if (!isValidEmail(email)) {
    return genericForgotResponse(res);
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await client.query(
      'SELECT id FROM users WHERE email = $1 FOR UPDATE',
      [email],
    );
    const user = result.rows[0];
    if (user) {
      const token = generateAuthToken();
      await client.query(
        `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
         VALUES ($1, $2, 'reset_password', CURRENT_TIMESTAMP + INTERVAL '60 minutes')`,
        [user.id, hashToken(token)],
      );
      await sendPasswordResetEmail({ to: email, token });
    }
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      await rollback(client);
    }
    console.error('Failed to send password reset email:', error);
  } finally {
    client?.release();
  }

  return genericForgotResponse(res);
});

router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 128 ||
    !isValidPassword(password)
  ) {
    return res.status(400).json({ error: 'Data reset kata sandi tidak valid.' });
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
       WHERE token_hash = $1 AND type = 'reset_password'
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
        error: 'Token reset tidak valid atau kedaluwarsa.',
      });
    }

    const passwordHash = await hashPassword(password);
    await client.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [passwordHash, authToken.user_id],
    );
    await client.query(
      'UPDATE auth_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [authToken.id],
    );
    await client.query('DELETE FROM sessions WHERE user_id = $1', [
      authToken.user_id,
    ]);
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

  return res.json({ message: 'Kata sandi berhasil diatur ulang.' });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!isValidPassword(newPassword)) {
    return res.status(400).json({ error: 'Kata sandi baru tidak valid.' });
  }

  const result = await pool.query(
    'SELECT password_hash FROM users WHERE id = $1',
    [req.user.id],
  );
  if (
    !result.rows[0] ||
    !(await verifyPassword(result.rows[0].password_hash, currentPassword))
  ) {
    return res.status(401).json({ error: 'Kata sandi saat ini salah.' });
  }

  const passwordHash = await hashPassword(newPassword);
  await pool.query(
    `WITH updated_user AS (
       UPDATE users
       SET password_hash = $1
       WHERE id = $2
       RETURNING id
     )
     DELETE FROM sessions
     WHERE user_id = (SELECT id FROM updated_user)
       AND token_hash <> $3`,
    [passwordHash, req.user.id, req.sessionTokenHash],
  );

  return res.json({ message: 'Kata sandi berhasil diubah.' });
});

router.post('/register', async (req, res) => {
  if (!rateLimit(`register:ip:${requestIp(req)}`, REGISTER_IP_LIMIT, REGISTER_WINDOW_MS, res)) {
    return;
  }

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
  const ip = requestIp(req);
  const ipAllowed = rateLimit(
    `resend:ip:${ip}`,
    RESEND_IP_LIMIT,
    RESEND_WINDOW_MS,
    res,
  );
  const emailAllowed = rateLimit(
    `resend:email:${ip}:${email.slice(0, 254)}`,
    RESEND_EMAIL_LIMIT,
    RESEND_WINDOW_MS,
    res,
  );
  if (!ipAllowed || !emailAllowed) {
    return;
  }
  if (!isValidEmail(email)) {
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
