const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const testDatabase = process.env.TEST_PGDATABASE?.trim() || 'bookmark_vault_test';
process.env.PGDATABASE = testDatabase;

module.exports = { testDatabase };
