const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
require('./helpers/env');
const { pool } = require('./helpers/db');
const { bootstrapAdmin } = require('../scripts/bootstrap-admin');

test('bootstrap creates an admin, backfills legacy items, and is idempotent', async () => {
  const email = `bootstrap-${randomUUID()}@example.com`;
  let itemId;

  await pool.query('ALTER TABLE vault_items ALTER COLUMN user_id DROP NOT NULL');
  try {
    const item = await pool.query(
      `INSERT INTO vault_items (title, type, content, user_id)
       VALUES ('Legacy item', 'bookmark', 'https://example.com', NULL)
       RETURNING id`,
    );
    itemId = item.rows[0].id;

    const env = { ADMIN_EMAIL: email, ADMIN_PASSWORD: 'bootstrap password 123' };
    const first = await bootstrapAdmin({ db: pool, env });
    const second = await bootstrapAdmin({ db: pool, env });

    assert.equal(first.created, true);
    assert.equal(first.admin.email, email);
    assert.equal(first.backfilled, 1);
    assert.equal(second.created, false);
    assert.equal(second.backfilled, 0);

    const admin = await pool.query(
      'SELECT id, is_admin FROM users WHERE email = $1',
      [email],
    );
    const legacyItem = await pool.query(
      'SELECT user_id FROM vault_items WHERE id = $1',
      [itemId],
    );
    assert.equal(admin.rowCount, 1);
    assert.equal(admin.rows[0].is_admin, true);
    assert.equal(legacyItem.rows[0].user_id, admin.rows[0].id);
  } finally {
    if (itemId !== undefined) {
      await pool.query('DELETE FROM vault_items WHERE id = $1', [itemId]);
    }
    await pool.query('DELETE FROM users WHERE email = $1', [email]);
    await pool.query('ALTER TABLE vault_items ALTER COLUMN user_id SET NOT NULL');
  }
});

test('bootstrap can skip when credentials, admins, and legacy items are absent', async () => {
  const queries = [];
  const client = {
    async query(query) {
      queries.push(query);
      if (query.includes('SELECT id, email FROM users WHERE is_admin')) {
        return { rowCount: 0, rows: [] };
      }
      if (query.includes('SELECT EXISTS')) {
        return { rowCount: 1, rows: [{ has_unassigned_items: false }] };
      }
      return { rowCount: 0, rows: [] };
    },
    release() {},
  };
  const db = { async connect() { return client; } };

  const result = await bootstrapAdmin({ db, env: {} });

  assert.equal(result.admin, null);
  assert.equal(result.skipped, true);
  assert.ok(queries.includes('COMMIT'));
  assert.ok(!queries.includes('ROLLBACK'));
});

test('bootstrap still requires credentials when unassigned legacy items exist', async () => {
  const client = {
    async query(query) {
      if (query.includes('SELECT id, email FROM users WHERE is_admin')) {
        return { rowCount: 0, rows: [] };
      }
      if (query.includes('SELECT EXISTS')) {
        return { rowCount: 1, rows: [{ has_unassigned_items: true }] };
      }
      return { rowCount: 0, rows: [] };
    },
    release() {},
  };
  const db = { async connect() { return client; } };

  await assert.rejects(
    bootstrapAdmin({ db, env: {} }),
    /ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi/,
  );
});

after(() => pool.end());
