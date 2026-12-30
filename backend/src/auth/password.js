const argon2 = require('argon2');

async function hashPassword(password) {
  if (typeof password !== 'string') {
    throw new TypeError('Password harus berupa teks.');
  }

  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

async function verifyPassword(passwordHash, password) {
  if (typeof passwordHash !== 'string' || typeof password !== 'string') {
    return false;
  }

  return argon2.verify(passwordHash, password);
}

module.exports = { hashPassword, verifyPassword };
