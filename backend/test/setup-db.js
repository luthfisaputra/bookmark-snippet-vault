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
  const migrateBin = path.resolve(
    backendDir,
    'node_modules/.bin/node-pg-migrate',
  );

  execFileSync(
    migrateBin,
    ['up', '-m', 'migrations', '--envPath', '.env'],
    {
      cwd: backendDir,
      env: { ...process.env, PGDATABASE: testDatabase },
      stdio: 'inherit',
    },
  );

  console.log(`Test database ready: ${testDatabase}`);
}

main().catch((error) => {
  console.error('Failed to prepare test database:', error);
  process.exit(1);
});
