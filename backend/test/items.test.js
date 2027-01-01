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
      type: 'bookmark',
      content: 'https://example.com',
      tags: '',
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body;
}

after(() => pool.end());

describe('Items API - CRUD dan validasi lama', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('GET /api/health mengembalikan status ok', async () => {
    const response = await request(app).get('/api/health').expect(200);
    assert.deepEqual(response.body, { status: 'ok', db: 'ok' });
  });

  test('POST menolak input wajib yang kosong atau tidak valid', async () => {
    const missing = await request(app)
      .post('/api/items')
      .send({ title: '', type: 'bookmark', content: 'https://example.com' })
      .expect(400);
    assert.match(missing.body.error, /required/i);

    await request(app)
      .post('/api/items')
      .send({ title: 'Tes', type: 'note', content: 'isi' })
      .expect(400);

    await request(app)
      .post('/api/items')
      .send({ title: 'Tes', type: 'snippet', content: 'x', tags: ['a'] })
      .expect(400);

    await request(app)
      .post('/api/items')
      .send({ title: 'Tes', type: 'snippet', content: '   ' })
      .expect(400);
  });

  test('POST menyimpan item dengan tag dirapikan dan didedupe case-insensitive', async () => {
    const item = await createItem({
      title: '  Belajar SQL  ',
      type: 'snippet',
      content: 'SELECT 1;',
      tags: ' js, SQL , js,  ,',
    });

    assert.equal(item.title, 'Belajar SQL');
    assert.deepEqual(item.tags, ['js', 'SQL']);
    assert.equal(item.favorite, false);
    assert.equal(item.archived, false);
    assert.equal(item.language, null);
    assert.equal(item.deleted_at, null);
    assert.ok(item.updated_at);
  });

  test('GET daftar mendukung filter lama type, tag, dan search', async () => {
    const sqlItem = await createItem({
      title: 'Query SQL',
      type: 'snippet',
      content: 'SELECT * FROM users',
      tags: 'database, sql',
    });
    const bookmark = await createItem({
      title: 'Dokumentasi Express',
      type: 'bookmark',
      content: 'https://expressjs.com',
      tags: 'node',
    });

    const byType = await request(app)
      .get('/api/items?type=snippet')
      .expect(200);
    assert.deepEqual(
      byType.body.map((item) => item.id),
      [sqlItem.id],
    );

    const byTag = await request(app).get('/api/items?tag=SQL').expect(200);
    assert.deepEqual(
      byTag.body.map((item) => item.id),
      [sqlItem.id],
    );

    const bySearch = await request(app)
      .get('/api/items?search=express')
      .expect(200);
    assert.deepEqual(
      bySearch.body.map((item) => item.id),
      [bookmark.id],
    );

    await request(app).get('/api/items?tag=a&tag=b').expect(400);
  });

  test('GET detail menangani id valid, tidak ditemukan, dan tidak valid', async () => {
    const item = await createItem({ title: 'Detail' });

    const response = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.equal(response.body.id, item.id);

    await request(app).get('/api/items/99999').expect(404);
    await request(app).get('/api/items/abc').expect(404);
    await request(app).get('/api/items/0').expect(404);
  });

  test('PUT memperbarui field lama dan menangani validasi/404', async () => {
    const item = await createItem({ title: 'Lama' });

    const updated = await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Baru',
        type: 'snippet',
        content: 'const x = 1;',
        tags: 'js, baru',
      })
      .expect(200);
    assert.equal(updated.body.title, 'Baru');
    assert.equal(updated.body.type, 'snippet');
    assert.deepEqual(updated.body.tags, ['js', 'baru']);

    await request(app)
      .put(`/api/items/${item.id}`)
      .send({ title: '', type: 'snippet', content: 'x' })
      .expect(400);

    await request(app)
      .put('/api/items/99999')
      .send({ title: 'X', type: 'snippet', content: 'x' })
      .expect(404);
    await request(app)
      .put('/api/items/abc')
      .send({ title: 'X', type: 'snippet', content: 'x' })
      .expect(404);
  });

  test('JSON tidak valid menghasilkan 400', async () => {
    const response = await request(app)
      .post('/api/items')
      .set('Content-Type', 'application/json')
      .send('{"title":');
    assert.equal(response.status, 400);
    assert.equal(response.body.error, 'Invalid JSON body.');
  });
});

describe('Items API - field baru', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('POST menerima favorite, archived, dan language', async () => {
    const item = await createItem({
      title: 'Snippet JS',
      type: 'snippet',
      content: 'console.log("hi")',
      language: 'javascript',
      favorite: true,
      archived: true,
    });

    assert.equal(item.favorite, true);
    assert.equal(item.archived, true);
    assert.equal(item.language, 'javascript');
  });

  test('POST memvalidasi tipe dan panjang field baru', async () => {
    await request(app)
      .post('/api/items')
      .send({ title: 'A', type: 'snippet', content: 'x', favorite: 'ya' })
      .expect(400);
    await request(app)
      .post('/api/items')
      .send({ title: 'A', type: 'snippet', content: 'x', archived: 1 })
      .expect(400);
    await request(app)
      .post('/api/items')
      .send({ title: 'A', type: 'snippet', content: 'x', language: 123 })
      .expect(400);
    await request(app)
      .post('/api/items')
      .send({
        title: 'A',
        type: 'snippet',
        content: 'x',
        language: 'a'.repeat(31),
      })
      .expect(400);
  });

  test('PUT tanpa field baru mempertahankan nilai lama', async () => {
    const item = await createItem({
      title: 'Awal',
      type: 'snippet',
      content: 'print(1)',
      language: 'python',
      favorite: true,
      archived: true,
    });

    const response = await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Diubah',
        type: 'snippet',
        content: 'print(2)',
        tags: 'python',
      })
      .expect(200);

    assert.equal(response.body.favorite, true);
    assert.equal(response.body.archived, true);
    assert.equal(response.body.language, 'python');
  });

  test('PUT dapat mengubah dan mengosongkan field baru', async () => {
    const item = await createItem({
      title: 'Awal',
      type: 'snippet',
      content: 'x',
      language: 'python',
      favorite: true,
      archived: true,
    });

    const updated = await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Awal',
        type: 'snippet',
        content: 'x',
        favorite: false,
        archived: false,
        language: null,
      })
      .expect(200);

    assert.equal(updated.body.favorite, false);
    assert.equal(updated.body.archived, false);
    assert.equal(updated.body.language, null);

    const cleared = await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Awal',
        type: 'snippet',
        content: 'x',
        language: 'go',
      })
      .expect(200);
    assert.equal(cleared.body.language, 'go');

    const empty = await request(app)
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Awal',
        type: 'snippet',
        content: 'x',
        language: '  ',
      })
      .expect(200);
    assert.equal(empty.body.language, null);
  });
});

describe('Items API - filter, sort, dan paginasi', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('default menyembunyikan item terarsip dan terhapus serta mendukung filter', async () => {
    const active = await createItem({ title: 'Aktif', favorite: true });
    const other = await createItem({ title: 'Biasa' });
    const archived = await createItem({
      title: 'Arsip',
      archived: true,
      favorite: true,
    });
    const trashed = await createItem({ title: 'Sampah' });
    await request(app).delete(`/api/items/${trashed.id}`).expect(200);

    const defaultList = await request(app).get('/api/items').expect(200);
    assert.deepEqual(
      defaultList.body.map((item) => item.id).sort((a, b) => a - b),
      [active.id, other.id].sort((a, b) => a - b),
    );
    assert.equal(defaultList.headers['x-total-count'], '2');

    const favorites = await request(app)
      .get('/api/items?favorite=true')
      .expect(200);
    assert.deepEqual(
      favorites.body.map((item) => item.id),
      [active.id],
    );

    const nonFavorites = await request(app)
      .get('/api/items?favorite=false')
      .expect(200);
    assert.deepEqual(
      nonFavorites.body.map((item) => item.id),
      [other.id],
    );

    const archivedList = await request(app)
      .get('/api/items?archived=true')
      .expect(200);
    assert.deepEqual(
      archivedList.body.map((item) => item.id),
      [archived.id],
    );

    const trashedList = await request(app)
      .get('/api/items?trashed=true')
      .expect(200);
    assert.deepEqual(
      trashedList.body.map((item) => item.id),
      [trashed.id],
    );

    await request(app).get('/api/items?favorite=ya').expect(400);
    await request(app).get('/api/items?archived=1').expect(400);
    await request(app).get('/api/items?trashed=nope').expect(400);
  });

  test('sortir newest, oldest, title, dan updated', async () => {
    const bravo = await createItem({ title: 'Bravo' });
    const alpha = await createItem({ title: 'alpha' });
    const charlie = await createItem({ title: 'Charlie' });

    await pool.query(
      `UPDATE vault_items AS v
       SET created_at = data.created_at, updated_at = data.updated_at
       FROM (VALUES
         ($1::int, '2024-01-02T00:00:00Z'::timestamptz, '2024-02-01T00:00:00Z'::timestamptz),
         ($2::int, '2024-01-01T00:00:00Z'::timestamptz, '2024-03-01T00:00:00Z'::timestamptz),
         ($3::int, '2024-01-03T00:00:00Z'::timestamptz, '2024-01-05T00:00:00Z'::timestamptz)
       ) AS data(id, created_at, updated_at)
       WHERE v.id = data.id`,
      [bravo.id, alpha.id, charlie.id],
    );

    // Trigger updated_at BEFORE UPDATE akan menimpa nilai updated_at di atas.
    await pool.query('ALTER TABLE vault_items DISABLE TRIGGER vault_items_set_updated_at');
    try {
      await pool.query(
        `UPDATE vault_items AS v
         SET updated_at = data.updated_at
         FROM (VALUES
           ($1::int, '2024-02-01T00:00:00Z'::timestamptz),
           ($2::int, '2024-03-01T00:00:00Z'::timestamptz),
           ($3::int, '2024-01-05T00:00:00Z'::timestamptz)
         ) AS data(id, updated_at)
         WHERE v.id = data.id`,
        [bravo.id, alpha.id, charlie.id],
      );
    } finally {
      await pool.query('ALTER TABLE vault_items ENABLE TRIGGER vault_items_set_updated_at');
    }

    const newest = await request(app).get('/api/items?sort=newest').expect(200);
    assert.deepEqual(
      newest.body.map((item) => item.id),
      [charlie.id, bravo.id, alpha.id],
    );

    const oldest = await request(app).get('/api/items?sort=oldest').expect(200);
    assert.deepEqual(
      oldest.body.map((item) => item.id),
      [alpha.id, bravo.id, charlie.id],
    );

    const byTitle = await request(app).get('/api/items?sort=title').expect(200);
    assert.deepEqual(
      byTitle.body.map((item) => item.title),
      ['alpha', 'Bravo', 'Charlie'],
    );

    const byUpdated = await request(app)
      .get('/api/items?sort=updated')
      .expect(200);
    assert.deepEqual(
      byUpdated.body.map((item) => item.id),
      [alpha.id, bravo.id, charlie.id],
    );

    await request(app).get('/api/items?sort=bogus').expect(400);
  });

  test('limit dan offset mengembalikan X-Total-Count yang benar', async () => {
    const first = await createItem({ title: 'Satu' });
    const second = await createItem({ title: 'Dua' });
    const third = await createItem({ title: 'Tiga' });

    const page = await request(app)
      .get('/api/items?sort=oldest&limit=2&offset=1')
      .expect(200);

    assert.equal(page.headers['x-total-count'], '3');
    assert.deepEqual(
      page.body.map((item) => item.id),
      [second.id, third.id],
    );
    assert.ok(!page.body.some((item) => item.id === first.id));

    const emptyPage = await request(app)
      .get('/api/items?limit=5&offset=10')
      .expect(200);
    assert.deepEqual(emptyPage.body, []);
    assert.equal(emptyPage.headers['x-total-count'], '3');

    await request(app).get('/api/items?limit=0').expect(400);
    await request(app).get('/api/items?limit=abc').expect(400);
    await request(app).get('/api/items?offset=-1').expect(400);
  });
});
