const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('production config fails fast when APP_BASE_URL is invalid', () => {
  const result = spawnSync(
    process.execPath,
    ['-e', "require('./src/config')"],
    {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        APP_BASE_URL: 'not-a-url',
        PGHOST: 'localhost',
        PGDATABASE: 'bookmark_vault_test',
        PGUSER: 'postgres',
        PGPASSWORD: '',
      },
      encoding: 'utf8',
    },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /APP_BASE_URL harus berupa URL origin/);
});
