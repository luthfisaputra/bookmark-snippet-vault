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
      favorite: false,
      archived: false,
      language: 'javascript',
      notes: 'Catatan awal',
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body;
}

function assertUnchanged(actual, expected, fields) {
  for (const field of fields) {
    assert.deepEqual(actual[field], expected[field], `${field} should not change`);
  }
}

after(() => pool.end());

describe('Items API - PATCH parsial item', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('PATCH satu field hanya mengubah field tersebut', async () => {
    const item = await createItem();

    const response = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ favorite: true })
      .expect(200);

    assert.equal(response.body.id, item.id);
    assert.equal(response.body.favorite, true);
    assertUnchanged(response.body, item, [
      'title',
      'type',
      'content',
      'tags',
      'archived',
      'language',
      'notes',
      'created_at',
      'deleted_at',
    ]);

    const archived = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ archived: true })
      .expect(200);

    assert.equal(archived.body.archived, true);
    assert.equal(archived.body.favorite, true);
    assertUnchanged(archived.body, item, [
      'title',
      'type',
      'content',
      'tags',
      'language',
      'notes',
    ]);

    const detail = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.equal(detail.body.favorite, true);
    assert.equal(detail.body.archived, true);
    assert.equal(detail.body.language, 'javascript');
    assert.equal(detail.body.notes, 'Catatan awal');
  });

  test('PATCH beberapa field sekaligus merapikan language dan notes', async () => {
    const item = await createItem();

    const updated = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({
        favorite: true,
        archived: true,
        language: '  typescript  ',
        notes: '  Catatan diperbarui  ',
      })
      .expect(200);

    assert.equal(updated.body.favorite, true);
    assert.equal(updated.body.archived, true);
    assert.equal(updated.body.language, 'typescript');
    assert.equal(updated.body.notes, 'Catatan diperbarui');
    assertUnchanged(updated.body, item, [
      'title',
      'type',
      'content',
      'tags',
      'created_at',
      'deleted_at',
    ]);

    const cleared = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ language: '   ', notes: null })
      .expect(200);

    assert.equal(cleared.body.language, null);
    assert.equal(cleared.body.notes, null);
    assert.equal(cleared.body.favorite, true);
    assert.equal(cleared.body.archived, true);
  });

  test('PATCH menolak body kosong, field tak dikenal, dan tipe tidak valid dengan 400', async () => {
    const item = await createItem();

    const empty = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({})
      .expect(400);
    assert.match(empty.body.error, /field/i);

    await request(app).patch(`/api/items/${item.id}`).expect(400);

    const unknown = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ favorite: true, title: 'Tidak boleh berubah' })
      .expect(400);
    assert.match(unknown.body.error, /unknown/i);

    await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ type: 'bookmark' })
      .expect(400);

    await request(app)
      .patch(`/api/items/${item.id}`)
      .send([{ favorite: true }])
      .expect(400);

    const invalidPayloads = [
      { favorite: 'true' },
      { favorite: 1 },
      { favorite: null },
      { archived: 'false' },
      { archived: 0 },
      { archived: null },
      { language: 123 },
      { language: true },
      { language: ['js'] },
      { language: 'a'.repeat(31) },
      { notes: 123 },
      { notes: true },
      { notes: { text: 'catatan' } },
      { notes: 'a'.repeat(1001) },
    ];

    for (const payload of invalidPayloads) {
      await request(app)
        .patch(`/api/items/${item.id}`)
        .send(payload)
        .expect(400);
    }

    const detail = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.equal(detail.body.favorite, false);
    assert.equal(detail.body.archived, false);
    assert.equal(detail.body.language, 'javascript');
    assert.equal(detail.body.notes, 'Catatan awal');
    assert.equal(detail.body.title, 'Contoh Item');
  });

  test('PATCH ID tidak valid atau tidak ditemukan mengembalikan 404', async () => {
    for (const id of ['abc', '0', '-1', '1.5', '99999', '2147483648']) {
      await request(app)
        .patch(`/api/items/${id}`)
        .send({ favorite: true })
        .expect(404);
    }
  });

  test('PATCH memperbarui updated_at melalui trigger tanpa mengubah field lain', async () => {
    const item = await createItem();
    const oldUpdatedAt = '2000-01-01T00:00:00.000Z';

    await pool.query(
      'UPDATE vault_items SET updated_at = $1 WHERE id = $2',
      [oldUpdatedAt, item.id],
    );

    const response = await request(app)
      .patch(`/api/items/${item.id}`)
      .send({ notes: 'Diubah' })
      .expect(200);

    assert.equal(response.body.notes, 'Diubah');
    assert.ok(
      new Date(response.body.updated_at).getTime() >
        new Date(oldUpdatedAt).getTime(),
    );
    assertUnchanged(response.body, item, [
      'title',
      'type',
      'content',
      'tags',
      'favorite',
      'archived',
      'language',
      'created_at',
      'deleted_at',
    ]);
  });
});
