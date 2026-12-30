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
      content: 'const value = 1;',
      tags: 'js, awal',
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body;
}

function makeImportItem(overrides = {}) {
  return {
    id: 999,
    title: 'Item Impor',
    type: 'bookmark',
    content: 'https://example.com',
    tags: ['impor', 'web'],
    favorite: false,
    archived: false,
    language: null,
    notes: null,
    created_at: '2024-01-02T03:04:05.000Z',
    updated_at: '2024-02-03T04:05:06.000Z',
    deleted_at: null,
    ...overrides,
  };
}

async function fetchAllRows() {
  const result = await pool.query('SELECT * FROM vault_items ORDER BY id ASC');
  return result.rows;
}

function assertTimestampsMatch(actual, expected) {
  assert.equal(new Date(actual).getTime(), new Date(expected).getTime());
}

after(() => pool.end());

describe('Backup API - export/import JSON', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('GET /api/backup/export mengembalikan semua item lengkap urut id ASC', async () => {
    const snippet = await createItem({
      title: 'Snippet JS',
      type: 'snippet',
      content: 'console.log("hi")',
      tags: 'javascript, contoh',
      favorite: true,
      language: 'javascript',
      notes: 'Catatan snippet',
    });

    const bookmark = await createItem({
      title: 'Bookmark Arsip',
      type: 'bookmark',
      content: 'https://example.com/arsip',
      tags: 'arsip',
      archived: true,
      notes: 'Catatan arsip',
    });

    const trashed = await createItem({
      title: 'Bookmark Sampah',
      type: 'bookmark',
      content: 'https://example.com/sampah',
      tags: '',
    });

    await request(app)
      .delete(`/api/items/${trashed.id}`)
      .expect(200);

    const response = await request(app)
      .get('/api/backup/export')
      .expect(200);

    assert.equal(response.body.version, 1);
    assert.ok(!Number.isNaN(new Date(response.body.exportedAt).getTime()));
    assert.equal(response.body.items.length, 3);
    assert.deepEqual(
      response.body.items.map((item) => item.id),
      [snippet.id, bookmark.id, trashed.id],
    );

    const exportedSnippet = response.body.items[0];
    for (const field of [
      'id',
      'title',
      'type',
      'content',
      'tags',
      'favorite',
      'archived',
      'language',
      'notes',
      'created_at',
      'updated_at',
      'deleted_at',
    ]) {
      assert.ok(
        Object.hasOwn(exportedSnippet, field),
        `exported item should include ${field}`,
      );
    }

    assert.equal(exportedSnippet.title, 'Snippet JS');
    assert.deepEqual(exportedSnippet.tags, ['javascript', 'contoh']);
    assert.equal(exportedSnippet.favorite, true);
    assert.equal(exportedSnippet.language, 'javascript');
    assert.equal(exportedSnippet.notes, 'Catatan snippet');

    const exportedArchived = response.body.items[1];
    assert.equal(exportedArchived.archived, true);
    assert.equal(exportedArchived.deleted_at, null);

    const exportedTrashed = response.body.items[2];
    assert.ok(exportedTrashed.deleted_at);
  });

  test('POST /api/backup/import mode replace menghapus data lama lalu insert ulang', async () => {
    await createItem({ title: 'Data Lama 1' });
    await createItem({ title: 'Data Lama 2' });

    const importItems = [
      makeImportItem({
        id: 500,
        title: 'Item Baru A',
        type: 'snippet',
        content: 'let a = 1;',
        tags: ['satu'],
        favorite: true,
        archived: true,
        language: 'javascript',
        notes: 'Catatan A',
        created_at: '2024-01-02T03:04:05.000Z',
        updated_at: '2024-02-03T04:05:06.000Z',
      }),
      makeImportItem({
        id: 600,
        title: 'Item Baru B',
        content: 'https://example.com/b',
        tags: ['dua', 'tiga'],
        deleted_at: '2024-03-04T05:06:07.000Z',
      }),
    ];

    const response = await request(app)
      .post('/api/backup/import')
      .send({ mode: 'replace', items: importItems })
      .expect(200);

    assert.deepEqual(response.body, { mode: 'replace', imported: 2 });

    const rows = await fetchAllRows();
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows.map((row) => row.title),
      ['Item Baru A', 'Item Baru B'],
    );

    const [first, second] = rows;
    assert.equal(first.id, 1);
    assert.equal(first.type, 'snippet');
    assert.equal(first.content, 'let a = 1;');
    assert.deepEqual(first.tags, ['satu']);
    assert.equal(first.favorite, true);
    assert.equal(first.archived, true);
    assert.equal(first.language, 'javascript');
    assert.equal(first.notes, 'Catatan A');
    assertTimestampsMatch(first.created_at, importItems[0].created_at);
    assertTimestampsMatch(first.updated_at, importItems[0].updated_at);
    assert.equal(first.deleted_at, null);

    assert.equal(second.id, 2);
    assert.notEqual(first.id, importItems[0].id);
    assert.notEqual(second.id, importItems[1].id);
    assert.deepEqual(second.tags, ['dua', 'tiga']);
    assertTimestampsMatch(second.created_at, importItems[1].created_at);
    assertTimestampsMatch(second.updated_at, importItems[1].updated_at);
    assertTimestampsMatch(second.deleted_at, importItems[1].deleted_at);
  });

  test('POST /api/backup/import mode merge menambah semua item tanpa dedupe', async () => {
    const existing = await createItem({
      title: 'Item Lama',
      content: 'https://example.com/lama',
    });

    const importItems = [
      makeImportItem({ id: existing.id, title: 'Item Lama' }),
      makeImportItem({ id: existing.id, title: 'Item Lama' }),
    ];

    const response = await request(app)
      .post('/api/backup/import')
      .send({ mode: 'merge', items: importItems })
      .expect(200);

    assert.deepEqual(response.body, { mode: 'merge', imported: 2 });

    const rows = await fetchAllRows();
    assert.equal(rows.length, 3);
    assert.equal(rows[0].id, existing.id);
    assert.equal(rows[0].title, 'Item Lama');
    assert.equal(rows[1].title, 'Item Lama');
    assert.equal(rows[2].title, 'Item Lama');
    assert.ok(rows[1].id !== existing.id);
    assert.ok(rows[2].id !== existing.id);
    assert.ok(rows[1].id !== rows[2].id);
  });

  test('payload invalid mengembalikan 400 dan tidak mengubah database', async () => {
    const existing = await createItem({
      title: 'Tetap Ada',
      content: 'https://example.com/tetap',
    });

    const before = await fetchAllRows();

    const invalidPayloads = [
      {
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid' }),
          makeImportItem({ title: '' }),
        ],
      },
      {
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid' }),
          makeImportItem({ type: 'catatan' }),
        ],
      },
      {
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid' }),
          makeImportItem({ content: '   ' }),
        ],
      },
      {
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid' }),
          makeImportItem({ tags: 'bukan-array-valid' }),
        ],
      },
      {
        mode: 'merge',
        items: [
          makeImportItem({ title: 'Valid' }),
          makeImportItem({ favorite: 'ya' }),
        ],
      },
      {
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid' }),
          null,
        ],
      },
      {
        mode: 'replace',
        items: 'bukan array',
      },
      {
        mode: 'replace',
      },
    ];

    for (const payload of invalidPayloads) {
      await request(app)
        .post('/api/backup/import')
        .send(payload)
        .expect(400);
    }

    const after = await fetchAllRows();
    assert.equal(after.length, before.length);
    assert.equal(after.length, 1);
    assert.equal(after[0].id, existing.id);
    assert.equal(after[0].title, 'Tetap Ada');
    assert.equal(after[0].content, 'https://example.com/tetap');
  });

  test('mode invalid mengembalikan 400 dan tidak mengubah database', async () => {
    await createItem({
      title: 'Tetap Ada',
      content: 'https://example.com/tetap',
    });

    for (const mode of ['overwrite', '', null, undefined, 123]) {
      const payload = { items: [makeImportItem({ title: 'Tidak Boleh Masuk' })] };
      if (mode !== undefined) {
        payload.mode = mode;
      }

      await request(app)
        .post('/api/backup/import')
        .send(payload)
        .expect(400);
    }

    const rows = await fetchAllRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].title, 'Tetap Ada');
  });
});
