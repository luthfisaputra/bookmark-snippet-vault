const path = require('path');
const { execFileSync } = require('child_process');
const { Client } = require('pg');
const { testDatabase } = require('./helpers/env');

function quoteIdentifier(identifier) {
  return `"${String(identifier).replace(/"/g, '""')}"`;
}

async function ensureTestDatabase() {
  const client = new Client({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: 'postgres',
  });

  await client.connect();
  try {
    const existing = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [testDatabase],
    );

    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${quoteIdentifier(testDatabase)}`);
      console.log(`Created test database: ${testDatabase}`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  await ensureTestDatabase();

  const backendDir = path.resolve(__dirname, '..');
  const testEnv = {
    ...process.env,
    PGDATABASE: testDatabase,
    NODE_ENV: 'test',
    APP_BASE_URL: 'http://localhost:3000',
    COOKIE_SECURE: 'false',
    MAIL_TRANSPORT: 'json',
    ADMIN_EMAIL: 'test-admin@bookmark-vault.invalid',
    ADMIN_PASSWORD: 'test-bootstrap-admin-password',
  };
  const migrateBin = path.resolve(
    backendDir,
    'node_modules/.bin/node-pg-migrate',
  );

  // node-pg-migrate v9 menganggap argumen posisi sebagai nama file migrasi
  // spesifik, bukan target migrasi. Jalankan seluruh migrasi sekaligus agar
  // database test yang baru tetap memiliki baseline vault_items sebelum 005.
  execFileSync(
    migrateBin,
    ['up', '-m', 'migrations', '--envPath', '.env'],
    {
      cwd: backendDir,
      env: testEnv,
      stdio: 'inherit',
    },
  );

  execFileSync(process.execPath, ['scripts/bootstrap-admin.js'], {
    cwd: backendDir,
    env: testEnv,
    stdio: 'inherit',
  });

  const client = new Client({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: testDatabase,
  });
  await client.connect();
  try {
    const admin = await client.query(
      'SELECT id FROM users WHERE email = $1',
      ['test-admin@bookmark-vault.invalid'],
    );
    if (admin.rowCount !== 1) {
      throw new Error('Test admin bootstrap did not create exactly one admin.');
    }
    await client.query(
      `ALTER TABLE vault_items ALTER COLUMN user_id SET DEFAULT ${Number(
        admin.rows[0].id,
      )}`,
    );
  } finally {
    await client.end();
  }

  console.log(`Test database ready: ${testDatabase}`);
}

main().catch((error) => {
  console.error('Failed to prepare test database:', error);
  process.exit(1);
});
