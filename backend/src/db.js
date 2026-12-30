const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
  ...config.pg,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (error) => {
  // Jangan log objek error lengkap karena bisa memuat detail koneksi/kredensial.
  const code =
    typeof error?.code === 'string' && error.code.trim()
      ? error.code.trim()
      : 'POOL_ERROR';
  console.error(`Unexpected PostgreSQL pool error (${code}).`);
});

async function testConnection() {
  await pool.query('SELECT 1');
}

module.exports = { pool, testConnection };
