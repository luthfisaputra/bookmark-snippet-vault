const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
let request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool, resetDb } = require('./helpers/db');
const { createAuthenticatedUser, deleteUser } = require('./helpers/auth');

let testUser;

async function setupAuthenticatedTest() {
  await resetDb();
  const auth = await createAuthenticatedUser(app);
  testUser = auth.user;
  request = () => auth.client;
}

async function teardownAuthenticatedTest() {
  if (testUser) {
    await deleteUser(testUser.id);
    testUser = null;
  }
  request = require('supertest');
}

async function createItem(overrides = {}) {
  const response = await request(app)
    .post('/api/items')
    .send({
      title: 'Contoh Item',
      type: 'snippet',
      content: 'SELECT 1;',
      tags: '',
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body;
}

after(() => pool.end());

describe('Items API - pencarian penuh (FTS + fallback ILIKE)', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('skema memiliki kolom search_vector, trigger, dan index GIN', async () => {
    const column = await pool.query(
      `SELECT data_type
       FROM information_schema.columns
       WHERE table_name = 'vault_items' AND column_name = 'search_vector'`,
    );
    assert.equal(column.rowCount, 1);
    assert.equal(column.rows[0].data_type, 'tsvector');

    const index = await pool.query(
      `SELECT indexdef
       FROM pg_indexes
       WHERE tablename = 'vault_items' AND indexname = 'idx_vault_items_search_vector_gin'`,
    );
    assert.equal(index.rowCount, 1);
    assert.match(index.rows[0].indexdef, /USING gin \(search_vector\)/i);

    const trigger = await pool.query(
      `SELECT trigger_name
       FROM information_schema.triggers
       WHERE event_object_table = 'vault_items'
         AND trigger_name = 'vault_items_update_search_vector'`,
    );
    assert.ok(trigger.rowCount >= 1);
  });

  test('pencarian multi-kata lintas judul, isi, dan tag', async () => {
    const match = await createItem({
      title: 'Panduan Optimasi Query',
      type: 'snippet',
      content: 'EXPLAIN ANALYZE SELECT id FROM orders',
      tags: 'postgres, performa',
    });
    await createItem({
      title: 'Panduan Optimasi Frontend',
      type: 'bookmark',
      content: 'https://web.dev/performance',
      tags: 'browser, performa',
    });

    const response = await request(app)
      .get('/api/items')
      .query({ search: 'performa explain panduan' })
      .expect(200);

    assert.equal(response.headers['x-total-count'], '1');
    assert.deepEqual(
      response.body.map((item) => item.id),
      [match.id],
    );

    const crossCase = await request(app)
      .get('/api/items')
      .query({ search: 'POSTGRES ORDERS' })
      .expect(200);

    assert.equal(crossCase.headers['x-total-count'], '1');
    assert.deepEqual(
      crossCase.body.map((item) => item.id),
      [match.id],
    );
  });

  test('pencarian frasa dalam tanda kutip mencocokkan urutan kata tepat', async () => {
    const exact = await createItem({
      title: 'Catatan SQL',
      content: 'Belajar full text search PostgreSQL setiap hari',
      tags: 'database',
    });
    await createItem({
      title: 'Catatan Lain',
      content: 'Pencarian text full dengan indeks terbalik',
      tags: 'database',
    });

    const response = await request(app)
      .get('/api/items')
      .query({ search: '"full text search"' })
      .expect(200);

    assert.equal(response.headers['x-total-count'], '1');
    assert.deepEqual(
      response.body.map((item) => item.id),
      [exact.id],
    );
  });

  test('fallback ILIKE tetap mencocokkan substring/parsial pada judul, isi, dan tag', async () => {
    const byTitle = await createItem({
      title: 'Dokumentasi ExpressJS',
      type: 'bookmark',
      content: 'https://example.org/docs',
      tags: 'backend',
    });
    const byContent = await createItem({
      title: 'Tautan Referensi',
      type: 'bookmark',
      content: 'https://developer.mozilla.org/en-US/docs/Web',
      tags: 'web',
    });
    const byTag = await createItem({
      title: 'Snippet Utility',
      type: 'snippet',
      content: 'export const ok = true;',
      tags: 'productivity-tools',
    });

    const titleRes = await request(app)
      .get('/api/items')
      .query({ search: 'xpres' })
      .expect(200);
    assert.deepEqual(
      titleRes.body.map((item) => item.id),
      [byTitle.id],
    );

    const contentRes = await request(app)
      .get('/api/items')
      .query({ search: 'ozilla.or' })
      .expect(200);
    assert.deepEqual(
      contentRes.body.map((item) => item.id),
      [byContent.id],
    );

    const tagRes = await request(app)
      .get('/api/items')
      .query({ search: 'ductivity-to' })
      .expect(200);
    assert.deepEqual(
      tagRes.body.map((item) => item.id),
      [byTag.id],
    );
  });

  test('pencarian kosong diabaikan dan karakter khusus tidak menyebabkan 500', async () => {
    const first = await createItem({ title: 'Alpha Item' });
    const second = await createItem({ title: 'Beta Item' });

    const empty = await request(app)
      .get('/api/items')
      .query({ search: '   \t\n  ' })
      .expect(200);
    assert.equal(empty.headers['x-total-count'], '2');
    assert.deepEqual(
      empty.body.map((item) => item.id).sort((a, b) => a - b),
      [first.id, second.id].sort((a, b) => a - b),
    );

    const specialInputs = [
      '"',
      '-',
      ':',
      "'",
      '""',
      '---',
      '::',
      "'''",
      '"unclosed phrase',
      'alpha:beta',
      "don't",
      '()',
      '& | !',
      'alpha -',
    ];

    for (const input of specialInputs) {
      const response = await request(app)
        .get('/api/items')
        .query({ search: input })
        .expect(200);
      assert.ok(Array.isArray(response.body));
      assert.ok(response.headers['x-total-count'] !== undefined);
    }
  });

  test('operator negasi websearch_to_tsquery bekerja dengan baik', async () => {
    const modern = await createItem({
      title: 'Panduan Express Modern',
      content: 'Router v5 terbaru',
      tags: 'node',
    });
    await createItem({
      title: 'Panduan Express Legacy',
      content: 'Versi lama untuk arsip referensi',
      tags: 'node',
    });

    const response = await request(app)
      .get('/api/items')
      .query({ search: 'express -legacy' })
      .expect(200);

    assert.equal(response.headers['x-total-count'], '1');
    assert.deepEqual(
      response.body.map((item) => item.id),
      [modern.id],
    );
  });

  test('update item memperbarui search_vector melalui trigger', async () => {
    const item = await createItem({
      title: 'Judul Lama',
      content: 'Isi lama alfa',
      tags: 'taglama',
    });

    const beforeUpdate = await request(app)
      .get('/api/items')
      .query({ search: 'alfa taglama' })
      .expect(200);
    assert.deepEqual(
      beforeUpdate.body.map((row) => row.id),
      [item.id],
    );

    await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Judul Baru',
        type: 'snippet',
        content: 'Isi baru omega',
        tags: 'tagbaru',
      })
      .expect(200);

    const oldSearch = await request(app)
      .get('/api/items')
      .query({ search: 'alfa' })
      .expect(200);
    assert.equal(oldSearch.headers['x-total-count'], '0');
    assert.deepEqual(oldSearch.body, []);

    const newSearch = await request(app)
      .get('/api/items')
      .query({ search: 'baru omega tagbaru' })
      .expect(200);
    assert.equal(newSearch.headers['x-total-count'], '1');
    assert.deepEqual(
      newSearch.body.map((row) => row.id),
      [item.id],
    );
  });

  test('kombinasi pencarian dengan filter view, tipe, tag, sort, paginasi, dan X-Total-Count', async () => {
    const match1 = await createItem({
      title: 'Alpha Vault Snippet',
      type: 'snippet',
      content: 'query pencarian cepat',
      tags: 'sql, tips',
      favorite: true,
    });
    const match2 = await createItem({
      title: 'Beta Vault Snippet',
      type: 'snippet',
      content: 'query pencarian lanjutan',
      tags: 'sql, tips',
      favorite: true,
    });
    const match3 = await createItem({
      title: 'Gamma Vault Snippet',
      type: 'snippet',
      content: 'query pencarian lengkap',
      tags: 'sql, tips',
      favorite: true,
    });
    await createItem({
      title: 'Delta Bookmark',
      type: 'bookmark',
      content: 'https://example.com/query-pencarian',
      tags: 'sql, tips',
      favorite: true,
    });
    await createItem({
      title: 'Epsilon Archived Snippet',
      type: 'snippet',
      content: 'query pencarian arsip',
      tags: 'sql, tips',
      favorite: true,
      archived: true,
    });
    const trashed = await createItem({
      title: 'Zeta Trashed Snippet',
      type: 'snippet',
      content: 'query pencarian sampah',
      tags: 'sql, tips',
      favorite: true,
    });
    await request(app).delete(`/api/items/${trashed.id}`).expect(200);

    const page = await request(app)
      .get('/api/items')
      .query({
        search: 'query sql',
        type: 'snippet',
        tag: 'tips',
        favorite: 'true',
        sort: 'title',
        limit: '2',
        offset: '1',
      })
      .expect(200);

    assert.equal(page.headers['x-total-count'], '3');
    assert.deepEqual(
      page.body.map((item) => item.id),
      [match2.id, match3.id],
    );
    assert.ok(!page.body.some((item) => item.id === match1.id));

    const archivedRes = await request(app)
      .get('/api/items')
      .query({ search: 'query pencarian', archived: 'true' })
      .expect(200);
    assert.equal(archivedRes.headers['x-total-count'], '1');
    assert.equal(archivedRes.body[0].title, 'Epsilon Archived Snippet');

    const trashedRes = await request(app)
      .get('/api/items')
      .query({ search: 'query pencarian', trashed: 'true' })
      .expect(200);
    assert.equal(trashedRes.headers['x-total-count'], '1');
    assert.equal(trashedRes.body[0].id, trashed.id);
  });
});
