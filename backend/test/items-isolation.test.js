const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool, resetDb } = require('./helpers/db');
const { createAuthenticatedUser, deleteUser } = require('./helpers/auth');

let userA;
let userB;
let clientA;
let clientB;

async function createItem(client, overrides = {}) {
  const response = await client
    .post('/api/items')
    .send({
      title: 'Item Uji Isolasi',
      type: 'snippet',
      content: 'const value = 1;',
      tags: 'rahasia',
      ...overrides,
    })
    .expect(201);
  return response.body;
}

async function setupUsers() {
  await resetDb();
  const authA = await createAuthenticatedUser(app);
  const authB = await createAuthenticatedUser(app);
  userA = authA.user;
  userB = authB.user;
  clientA = authA.client;
  clientB = authB.client;
}

async function cleanupUsers() {
  if (userA) {
    await deleteUser(userA.id);
    userA = null;
  }
  if (userB) {
    await deleteUser(userB.id);
    userB = null;
  }
}

after(() => pool.end());

describe('Items API - isolasi pemilik', () => {
  beforeEach(setupUsers);
  afterEach(cleanupUsers);

  test('semua endpoint items menolak permintaan tanpa sesi', async () => {
    const item = await createItem(clientA);
    const anonymous = supertest(app);
    const body = {
      title: 'Item Tanpa Sesi',
      type: 'bookmark',
      content: 'https://example.com',
    };

    await anonymous.get('/api/items').expect(401);
    await anonymous.get(`/api/items/${item.id}`).expect(401);
    await anonymous.post('/api/items').send(body).expect(401);
    await anonymous.put(`/api/items/${item.id}`).send(body).expect(401);
    await anonymous
      .patch(`/api/items/${item.id}`)
      .send({ favorite: true })
      .expect(401);
    await anonymous.delete(`/api/items/${item.id}`).expect(401);
    await anonymous
      .delete(`/api/items/${item.id}?permanent=true`)
      .expect(401);
    await anonymous.post(`/api/items/${item.id}/restore`).expect(401);

    const result = await pool.query(
      'SELECT title, favorite, deleted_at FROM vault_items WHERE id = $1',
      [item.id],
    );
    assert.deepEqual(result.rows[0], {
      title: item.title,
      favorite: false,
      deleted_at: null,
    });
  });

  test('user B tidak dapat melihat atau mengubah item milik user A', async () => {
    const itemA = await createItem(clientA, {
      title: 'Item A Rahasia',
      tags: 'khusus-a',
      favorite: true,
    });
    const itemB = await createItem(clientB, {
      title: 'Item B',
      tags: 'khusus-b',
      type: 'bookmark',
      content: 'https://example.com/b',
    });

    assert.equal(itemA.user_id, userA.id);
    const list = await clientB.get('/api/items').expect(200);
    assert.deepEqual(list.body.map((item) => item.id), [itemB.id]);
    assert.equal(list.headers['x-total-count'], '1');

    for (const query of [
      { search: 'Item A Rahasia' },
      { type: 'snippet' },
      { tag: 'khusus-a' },
      { favorite: 'true' },
      { search: 'Item A Rahasia', sort: 'oldest', limit: '10', offset: '0' },
    ]) {
      const response = await clientB.get('/api/items').query(query).expect(200);
      assert.deepEqual(response.body, []);
      assert.equal(response.headers['x-total-count'], '0');
    }

    await clientB.get(`/api/items/${itemA.id}`).expect(404);
    await clientB
      .put(`/api/items/${itemA.id}`)
      .send({
        title: 'Diubah B',
        type: 'bookmark',
        content: 'https://attacker.example',
        tags: 'diubah',
      })
      .expect(404);
    await clientB
      .patch(`/api/items/${itemA.id}`)
      .send({ favorite: true })
      .expect(404);
    await clientB.delete(`/api/items/${itemA.id}`).expect(404);
    await clientB
      .delete(`/api/items/${itemA.id}?permanent=true`)
      .expect(404);

    const beforeTrash = await pool.query(
      'SELECT title, type, content, tags, favorite, deleted_at FROM vault_items WHERE id = $1',
      [itemA.id],
    );
    assert.deepEqual(beforeTrash.rows[0], {
      title: 'Item A Rahasia',
      type: 'snippet',
      content: 'const value = 1;',
      tags: ['khusus-a'],
      favorite: true,
      deleted_at: null,
    });

    await clientA.delete(`/api/items/${itemA.id}`).expect(200);
    await clientB.post(`/api/items/${itemA.id}/restore`).expect(404);
    const stillTrashed = await pool.query(
      'SELECT deleted_at FROM vault_items WHERE id = $1 AND user_id = $2',
      [itemA.id, userA.id],
    );
    assert.ok(stillTrashed.rows[0].deleted_at);
    await clientA.post(`/api/items/${itemA.id}/restore`).expect(200);
  });

  test('pemilik dapat melakukan CRUD, soft delete, restore, dan hapus permanen', async () => {
    const item = await createItem(clientA, {
      title: 'Item A',
      user_id: userB.id,
    });
    assert.equal(item.user_id, userA.id);

    await clientA.get(`/api/items/${item.id}`).expect(200);
    await clientA
      .put(`/api/items/${item.id}`)
      .send({
        title: 'Item A Diperbarui',
        type: 'bookmark',
        content: 'https://example.com/a',
        tags: 'pemilik',
      })
      .expect(200);
    await clientA
      .patch(`/api/items/${item.id}`)
      .send({ favorite: true })
      .expect(200);

    const deleted = await clientA.delete(`/api/items/${item.id}`).expect(200);
    assert.ok(deleted.body.deleted_at);
    await clientA.post(`/api/items/${item.id}/restore`).expect(200);
    await clientA.delete(`/api/items/${item.id}`).expect(200);
    await clientA
      .delete(`/api/items/${item.id}?permanent=true`)
      .expect(200);
    await clientA.get(`/api/items/${item.id}`).expect(404);
  });
});
