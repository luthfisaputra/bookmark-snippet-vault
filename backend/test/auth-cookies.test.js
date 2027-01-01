const { test } = require('node:test');
const assert = require('node:assert/strict');

// Muat env test sebelum config agar PGDATABASE (dari TEST_PGDATABASE) tersedia
// juga di CI yang tidak memiliki file backend/.env.
require('./helpers/env');

const config = require('../src/config');
const {
  SESSION_COOKIE_NAME,
  parseCookies,
  getCookie,
  setSessionCookie,
  clearSessionCookie,
} = require('../src/auth/cookies');

test('cookie parser decodes values and preserves equals signs', () => {
  const request = {
    headers: { cookie: 'other=hello%20world; vault_session=a%3Db; empty=' },
  };

  assert.deepEqual(parseCookies(request), {
    other: 'hello world',
    vault_session: 'a=b',
    empty: '',
  });
  assert.equal(getCookie(request, SESSION_COOKIE_NAME), 'a=b');
  assert.deepEqual(parseCookies('invalid; key=first; key=second'), {
    key: 'first',
  });
});

test('session cookie is HttpOnly, Lax, scoped to root, and clearable', () => {
  const headers = {};
  const response = { setHeader: (name, value) => (headers[name] = value) };

  setSessionCookie(response, 'opaque-token', 3600);
  assert.match(headers['Set-Cookie'], /^vault_session=opaque-token;/);
  assert.match(headers['Set-Cookie'], /HttpOnly/);
  assert.match(headers['Set-Cookie'], /SameSite=Lax/);
  assert.match(headers['Set-Cookie'], /Path=\//);
  assert.match(headers['Set-Cookie'], /Max-Age=3600/);
  assert.equal(headers['Set-Cookie'].includes('Secure'), config.cookieSecure);

  clearSessionCookie(response);
  assert.match(headers['Set-Cookie'], /^vault_session=;/);
  assert.match(headers['Set-Cookie'], /Max-Age=0/);
});
