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
      title: 'Item Trash',
      type: 'bookmark',
      content: 'https://example.com',
      tags: 'trash-test',
      ...overrides,
    })
    .expect(201);
  return response.body;
}

describe('Items API - trash dan restore', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);
  after(() => pool.end());

  test('DELETE memindahkan item ke sampah, trashed=true menampilkannya', async () => {
    const item = await createItem();

    const deleted = await request(app)
      .delete(`/api/items/${item.id}`)
      .expect(200);
    assert.ok(deleted.body.deleted_at);

    const active = await request(app).get('/api/items').expect(200);
    assert.deepEqual(active.body, []);
    assert.equal(active.headers['x-total-count'], '0');

    const trash = await request(app).get('/api/items?trashed=true').expect(200);
    assert.deepEqual(
      trash.body.map((row) => row.id),
      [item.id],
    );
    assert.ok(trash.body[0].deleted_at);

    // Menghapus item yang sudah ada di sampah tidak mengubah apa pun.
    await request(app).delete(`/api/items/${item.id}`).expect(404);
  });

  test('POST restore mengembalikan item dari sampah dan menangani 404', async () => {
    const item = await createItem();
    await request(app).delete(`/api/items/${item.id}`).expect(200);

    const restored = await request(app)
      .post(`/api/items/${item.id}/restore`)
      .expect(200);
    assert.equal(restored.body.deleted_at, null);

    const active = await request(app).get('/api/items').expect(200);
    assert.deepEqual(
      active.body.map((row) => row.id),
      [item.id],
    );

    await request(app).post(`/api/items/${item.id}/restore`).expect(404);
    await request(app).post('/api/items/99999/restore').expect(404);
    await request(app).post('/api/items/abc/restore').expect(404);
  });

  test('DELETE ?permanent=true menghapus permanen', async () => {
    const item = await createItem();
    await request(app).delete(`/api/items/${item.id}`).expect(200);

    const removed = await request(app)
      .delete(`/api/items/${item.id}?permanent=true`)
      .expect(200);
    assert.equal(removed.body.id, item.id);

    await request(app).get(`/api/items/${item.id}`).expect(404);
    const trash = await request(app).get('/api/items?trashed=true').expect(200);
    assert.deepEqual(trash.body, []);

    await request(app)
      .delete(`/api/items/${item.id}?permanent=true`)
      .expect(404);
    await request(app).delete('/api/items/abc?permanent=true').expect(404);
  });

  test('validasi parameter permanent dan id tidak valid', async () => {
    const item = await createItem();

    await request(app)
      .delete(`/api/items/${item.id}?permanent=mungkin`)
      .expect(400);
    await request(app).delete('/api/items/abc').expect(404);
    await request(app).delete('/api/items/99999').expect(404);
  });
});
