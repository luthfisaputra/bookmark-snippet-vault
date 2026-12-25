const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool(config.pg);

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

async function testConnection() {
  await pool.query('SELECT 1');
}

module.exports = { pool, testConnection };
