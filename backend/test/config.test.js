const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const backendDir = path.resolve(__dirname, '..');

const BASE_ENV = {
  ...process.env,
  NODE_ENV: 'production',
  PORT: '3000',
  PGHOST: 'localhost',
  PGPORT: '5432',
  PGDATABASE: 'bookmark_vault_test',
  PGUSER: 'postgres',
  PGPASSWORD: 'pg-super-secret-password',
  APP_BASE_URL: 'https://vault.example.com',
  COOKIE_SECURE: 'true',
  TRUST_PROXY: '1',
  SESSION_TTL_DAYS: '30',
  MAIL_TRANSPORT: 'json',
  SMTP_HOST: '',
  SMTP_PORT: '587',
  SMTP_USER: '',
  SMTP_PASS: '',
  SMTP_FROM: '',
};

function runConfig(overrides = {}, script = "require('./src/config')") {
  return spawnSync(process.execPath, ['-e', script], {
    cwd: backendDir,
    env: { ...BASE_ENV, ...overrides },
    encoding: 'utf8',
  });
}

test('production config valid dengan MAIL_TRANSPORT=json dan TRUST_PROXY numerik', () => {
  const result = runConfig(
    {},
    "const c = require('./src/config'); console.log(JSON.stringify({ trustProxy: c.trustProxy, sessionTtlDays: c.sessionTtlDays, cookieSecure: c.cookieSecure, appBaseUrl: c.appBaseUrl }));",
  );

  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout.trim().split('\n').pop());
  assert.deepEqual(parsed, {
    trustProxy: 1,
    sessionTtlDays: 30,
    cookieSecure: true,
    appBaseUrl: 'https://vault.example.com',
  });
});

test('production config menerima boolean TRUST_PROXY dan SMTP lengkap', () => {
  const result = runConfig({
    TRUST_PROXY: 'true',
    MAIL_TRANSPORT: 'smtp',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'smtp-user',
    SMTP_PASS: 'smtp-secret',
    SMTP_FROM: 'Bookmark Vault <no-reply@example.com>',
  });

  assert.equal(result.status, 0, result.stderr);
});

test('production config menolak APP_BASE_URL non-https', () => {
  const result = runConfig({ APP_BASE_URL: 'http://vault.example.com' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /APP_BASE_URL wajib menggunakan https/);
});

test('production config menolak COOKIE_SECURE=false', () => {
  const result = runConfig({ COOKIE_SECURE: 'false' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /COOKIE_SECURE harus true di production/);
});

test('production config menolak SMTP tidak lengkap', () => {
  const missingHost = runConfig({ MAIL_TRANSPORT: 'smtp' });
  assert.equal(missingHost.status, 1);
  assert.match(missingHost.stderr, /SMTP_HOST wajib diisi/);

  const missingCredentials = runConfig({
    MAIL_TRANSPORT: 'smtp',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_FROM: 'Bookmark Vault <no-reply@example.com>',
  });
  assert.equal(missingCredentials.status, 1);
  assert.match(missingCredentials.stderr, /SMTP_USER wajib diisi/);
  assert.match(missingCredentials.stderr, /SMTP_PASS wajib diisi/);

  const missingFrom = runConfig({
    MAIL_TRANSPORT: 'smtp',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'smtp-user',
    SMTP_PASS: 'smtp-secret',
  });
  assert.equal(missingFrom.status, 1);
  assert.match(missingFrom.stderr, /SMTP_FROM wajib diisi/);
});

test('production config menolak MAIL_TRANSPORT=memory', () => {
  const result = runConfig({ MAIL_TRANSPORT: 'memory' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /MAIL_TRANSPORT memory tidak diizinkan/);
});

test('config menolak TRUST_PROXY yang bukan boolean/angka valid', () => {
  for (const value of ['abc', '-1', '1.5', 'trust-proxy-secret']) {
    const result = runConfig({ TRUST_PROXY: value });
    assert.equal(result.status, 1, `TRUST_PROXY=${value} harus ditolak`);
    assert.match(result.stderr, /TRUST_PROXY harus bernilai/);
  }
});

test('config menolak SESSION_TTL_DAYS di luar rentang wajar', () => {
  for (const value of ['0', '-1', '366', '1.5', 'abc']) {
    const result = runConfig({ SESSION_TTL_DAYS: value });
    assert.equal(result.status, 1, `SESSION_TTL_DAYS=${value} harus ditolak`);
    assert.match(result.stderr, /SESSION_TTL_DAYS harus berupa bilangan bulat/);
  }
});

test('pesan error config tidak pernah mencetak secret atau kredensial', () => {
  const secrets = {
    PGPASSWORD: 'pg-password-leak-check',
    SMTP_PASS: 'smtp-pass-leak-check',
    SMTP_USER: 'smtp-user-leak-check',
  };
  const result = runConfig({
    ...secrets,
    APP_BASE_URL: 'http://vault.example.com',
    MAIL_TRANSPORT: 'smtp',
    TRUST_PROXY: 'trust-proxy-secret-value',
    SESSION_TTL_DAYS: 'session-ttl-secret-value',
  });

  assert.equal(result.status, 1);
  for (const value of [
    ...Object.values(secrets),
    'trust-proxy-secret-value',
    'session-ttl-secret-value',
  ]) {
    assert.equal(
      result.stderr.includes(value),
      false,
      `stderr tidak boleh memuat nilai sensitif: ${value}`,
    );
  }
});
