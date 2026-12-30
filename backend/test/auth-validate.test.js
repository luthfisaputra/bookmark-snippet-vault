const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isValidDisplayName,
  cleanDisplayName,
} = require('../src/auth/validate');

test('email normalization and validation are bounded and case-insensitive', () => {
  assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
  assert.equal(isValidEmail('  User@Example.COM '), true);
  for (const email of [
    '',
    'name@localhost',
    'a@@example.com',
    'a..b@example.com',
    'x'.repeat(250),
  ]) {
    assert.equal(isValidEmail(email), false, email);
  }
});

test('password and display name lengths are validated after cleaning', () => {
  assert.equal(isValidPassword('1234567890'), true);
  assert.equal(isValidPassword('123456789'), false);
  assert.equal(isValidPassword('x'.repeat(128)), true);
  assert.equal(isValidPassword('x'.repeat(129)), false);
  assert.equal(cleanDisplayName('  Ada\u0000 Lovelace  '), 'Ada Lovelace');
  assert.equal(isValidDisplayName('  Ada  '), true);
  assert.equal(isValidDisplayName(' \u0000 '), false);
  assert.equal(isValidDisplayName('x'.repeat(81)), false);
});
