const express = require('express');
const {
  clearSessionCookie,
  getCookie,
  SESSION_COOKIE_NAME,
} = require('../auth/cookies');
const { revokeSession } = require('../auth/session');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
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
