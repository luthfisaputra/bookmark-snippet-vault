const { createHash, randomBytes } = require('node:crypto');

function generateToken() {
  return randomBytes(32).toString('base64url');
}

function hashToken(token) {
  if (typeof token !== 'string') {
    throw new TypeError('Token harus berupa teks.');
  }

  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function generateInviteToken() {
  return generateToken();
}

function generateAuthToken() {
  return generateToken();
}

module.exports = {
  generateToken,
  hashToken,
  generateInviteToken,
  generateAuthToken,
};
