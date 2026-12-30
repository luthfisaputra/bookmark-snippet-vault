const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const REQUIRED_PG_VARS = ['PGHOST', 'PGDATABASE', 'PGUSER'];

function parseBoolean(rawValue, fallback, name, errors) {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }

  const normalized = rawValue.trim().toLowerCase();
  if (['true', '1'].includes(normalized)) {
    return true;
  }
  if (['false', '0'].includes(normalized)) {
    return false;
  }

  errors.push(`${name} harus bernilai true atau false.`);
  return fallback;
}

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
const nodeEnv = process.env.NODE_ENV?.trim() || 'development';

if (!['development', 'test', 'production'].includes(nodeEnv)) {
  errors.push('NODE_ENV harus bernilai development, test, atau production.');
}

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

const appBaseUrlValue = process.env.APP_BASE_URL?.trim();
const appBaseUrl = appBaseUrlValue || 'http://localhost:3000';
try {
  const parsedBaseUrl = new URL(appBaseUrl);
  if (
    !['http:', 'https:'].includes(parsedBaseUrl.protocol) ||
    parsedBaseUrl.username ||
    parsedBaseUrl.password ||
    parsedBaseUrl.pathname !== '/' ||
    parsedBaseUrl.search ||
    parsedBaseUrl.hash
  ) {
    throw new Error('invalid URL');
  }
} catch {
  errors.push('APP_BASE_URL harus berupa URL origin http atau https yang valid.');
}
if (nodeEnv === 'production' && !appBaseUrlValue) {
  errors.push('APP_BASE_URL wajib diisi di production.');
}

const cookieSecure = parseBoolean(
  process.env.COOKIE_SECURE,
  nodeEnv === 'production',
  'COOKIE_SECURE',
  errors,
);
if (nodeEnv === 'production' && !cookieSecure) {
  errors.push('COOKIE_SECURE harus true di production.');
}

const trustProxy = parseBoolean(
  process.env.TRUST_PROXY,
  false,
  'TRUST_PROXY',
  errors,
);

const sessionTtlDaysValue = process.env.SESSION_TTL_DAYS;
const sessionTtlDays =
  sessionTtlDaysValue === undefined || sessionTtlDaysValue.trim() === ''
    ? 30
    : Number(sessionTtlDaysValue.trim());
if (
  !Number.isInteger(sessionTtlDays) ||
  sessionTtlDays < 1 ||
  sessionTtlDays > 3650
) {
  errors.push('SESSION_TTL_DAYS harus berupa bilangan bulat antara 1 dan 3650.');
}

const mailTransport =
  process.env.MAIL_TRANSPORT?.trim().toLowerCase() ||
  (nodeEnv === 'production' ? 'smtp' : 'json');
if (!['smtp', 'json', 'memory'].includes(mailTransport)) {
  errors.push('MAIL_TRANSPORT harus bernilai smtp, json, atau memory.');
}

const smtpHost = process.env.SMTP_HOST?.trim() || '';
const smtpPort = parsePort(process.env.SMTP_PORT, 587);
const smtpUser = process.env.SMTP_USER?.trim() || '';
const smtpPass = process.env.SMTP_PASS || '';
const smtpFrom = process.env.SMTP_FROM?.trim() || '';
if (smtpPort === null) {
  errors.push('SMTP_PORT harus berupa angka bulat antara 1 dan 65535.');
}
if (Boolean(smtpUser) !== Boolean(smtpPass)) {
  errors.push('SMTP_USER dan SMTP_PASS harus diisi bersama.');
}
if (nodeEnv === 'production') {
  if (mailTransport !== 'smtp') {
    errors.push('MAIL_TRANSPORT harus bernilai smtp di production.');
  }
  if (!smtpHost) {
    errors.push('SMTP_HOST wajib diisi di production.');
  }
  if (!smtpFrom || /[\r\n]/.test(smtpFrom)) {
    errors.push('SMTP_FROM wajib diisi dan valid di production.');
  }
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
  nodeEnv,
  port,
  corsOrigins,
  appBaseUrl: appBaseUrl.replace(/\/+$/, ''),
  cookieSecure,
  trustProxy,
  sessionTtlDays,
  mailTransport,
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPass,
  smtpFrom: smtpFrom || 'Bookmark Vault <no-reply@localhost>',
  pg: {
    host: pgValues.PGHOST,
    port: pgPort,
    database: pgValues.PGDATABASE,
    user: pgValues.PGUSER,
    password: process.env.PGPASSWORD,
  },
};
