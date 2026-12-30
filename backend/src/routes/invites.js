const express = require('express');
const { pool } = require('../db');
const { generateInviteToken, hashToken } = require('../auth/tokens');
const { sendInviteEmail } = require('../auth/mailer');
const { normalizeEmail, isValidEmail } = require('../auth/validate');
const config = require('../config');
const { requireAuth } = require('../middleware/requireAuth');
const { requireAdmin } = require('../middleware/requireAdmin');

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT id, email,
            CASE
              WHEN revoked_at IS NOT NULL THEN 'revoked'
              WHEN used_at IS NOT NULL THEN 'used'
              WHEN expires_at <= CURRENT_TIMESTAMP THEN 'expired'
              ELSE 'pending'
            END AS status,
            created_at, expires_at, used_at, revoked_at
     FROM invites
     ORDER BY created_at DESC, id DESC`,
  );

  return res.json({ invites: result.rows });
});

router.post('/', async (req, res) => {
  const body = req.body;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Data undangan tidak valid.' });
  }

  let email = null;
  if (body.email !== undefined) {
    if (!isValidEmail(body.email)) {
      return res.status(400).json({ error: 'Alamat email tidak valid.' });
    }
    email = normalizeEmail(body.email);
  }

  const token = generateInviteToken();
  const result = await pool.query(
    `INSERT INTO invites (token_hash, email, created_by, expires_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '7 days')
     RETURNING id, email, created_at, expires_at, used_at, revoked_at`,
    [hashToken(token), email, req.user.id],
  );

  if (email) {
    await sendInviteEmail({ to: email, token });
  }

  return res.status(201).json({
    invite: { ...result.rows[0], status: 'pending' },
    inviteUrl: `${config.appBaseUrl}/?invite=${encodeURIComponent(token)}`,
  });
});

router.delete('/:id', async (req, res) => {
  if (
    !/^[1-9]\d*$/.test(req.params.id) ||
    !Number.isSafeInteger(Number(req.params.id))
  ) {
    return res.status(404).json({ error: 'Undangan tidak ditemukan.' });
  }

  const result = await pool.query(
    `UPDATE invites
     SET revoked_at = CURRENT_TIMESTAMP
     WHERE id = $1
       AND used_at IS NULL
       AND revoked_at IS NULL
       AND expires_at > CURRENT_TIMESTAMP
     RETURNING id, email, created_at, expires_at, used_at, revoked_at`,
    [Number(req.params.id)],
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Undangan tidak ditemukan.' });
  }

  return res.json({ invite: { ...result.rows[0], status: 'revoked' } });
});

module.exports = router;
