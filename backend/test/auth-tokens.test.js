const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const {
  generateToken,
  hashToken,
  generateInviteToken,
  generateAuthToken,
} = require('../src/auth/tokens');

test('tokens are unique 32-byte base64url values and hash to SHA-256 hex', () => {
  const tokens = [
    generateToken(),
    generateInviteToken(),
    generateAuthToken(),
  ];

  assert.equal(new Set(tokens).size, tokens.length);
  for (const token of tokens) {
    assert.equal(Buffer.from(token, 'base64url').length, 32);
    assert.match(token, /^[A-Za-z0-9_-]+$/);
    assert.equal(
      hashToken(token),
      createHash('sha256').update(token).digest('hex'),
    );
  }
  assert.equal(hashToken(tokens[0]).length, 64);
  assert.throws(() => hashToken(undefined), TypeError);
});
