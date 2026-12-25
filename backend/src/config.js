const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const REQUIRED_PG_VARS = ['PGHOST', 'PGDATABASE', 'PGUSER'];

function parsePort(rawValue, fallback) {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }

  const value = rawValue.trim();
  if (!/^\d+$/.test(value)) {
    return null;
  }

  const port = Number(value);
  if (port < 1 || port > 65535) {
    return null;
  }

  return port;
}

const errors = [];
const pgValues = {};

for (const name of REQUIRED_PG_VARS) {
  const value = process.env[name]?.trim();
  if (!value) {
    errors.push(`${name} wajib diisi.`);
  } else {
    pgValues[name] = value;
  }
}

const port = parsePort(process.env.PORT, 3000);
if (port === null) {
  errors.push('PORT harus berupa angka bulat antara 1 dan 65535.');
}

const pgPort = parsePort(process.env.PGPORT, 5432);
if (pgPort === null) {
  errors.push('PGPORT harus berupa angka bulat antara 1 dan 65535.');
}

if (errors.length > 0) {
  console.error(`Konfigurasi tidak valid:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

const corsOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

module.exports = {
  port,
  corsOrigins,
  pg: {
    host: pgValues.PGHOST,
    port: pgPort,
    database: pgValues.PGDATABASE,
    user: pgValues.PGUSER,
    password: process.env.PGPASSWORD,
  },
};
