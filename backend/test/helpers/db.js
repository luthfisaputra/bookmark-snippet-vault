require('./env');

const { pool } = require('../../src/db');

async function resetDb() {
  await pool.query('TRUNCATE TABLE vault_items RESTART IDENTITY');
}

module.exports = { pool, resetDb };
