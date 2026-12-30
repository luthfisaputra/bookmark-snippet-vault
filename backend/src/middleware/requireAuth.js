const { getCookie, SESSION_COOKIE_NAME } = require('../auth/cookies');
const { findUserBySession } = require('../auth/session');

async function requireAuth(req, res, next) {
  const token = getCookie(req, SESSION_COOKIE_NAME);
  if (!token) {
    return res.status(401).json({ error: 'Autentikasi diperlukan.' });
  }

  const user = await findUserBySession(token);
  if (!user) {
    return res.status(401).json({ error: 'Autentikasi diperlukan.' });
  }

  req.user = {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    is_admin: user.is_admin,
    email_verified_at: user.email_verified_at,
  };
  req.sessionTokenHash = user.token_hash;
  return next();
}

module.exports = { requireAuth };
