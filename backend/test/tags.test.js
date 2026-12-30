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
      title: 'Item Tag',
      type: 'bookmark',
      content: 'https://example.com',
      tags: '',
      ...overrides,
    })
    .expect(201);
  return response.body;
}

describe('Tags API', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);
  after(() => pool.end());

  test('GET /api/tags mengembalikan nama dan jumlah dari item aktif', async () => {
    await createItem({ tags: 'JS, Node' });
    await createItem({ tags: 'js, React' });
    await createItem({ tags: 'Arsip', archived: true });
    const trashed = await createItem({ tags: 'Sampah' });
    await request(app).delete(`/api/items/${trashed.id}`).expect(200);

    const response = await request(app).get('/api/tags').expect(200);
    const byLowerName = Object.fromEntries(
      response.body.map((tag) => [tag.name.toLowerCase(), tag]),
    );

    assert.equal(byLowerName.js.count, 2);
    assert.equal(byLowerName.node.count, 1);
    assert.equal(byLowerName.react.count, 1);
    assert.equal(byLowerName.arsip, undefined);
    assert.equal(byLowerName.sampah, undefined);
    assert.ok(response.body.every((tag) => typeof tag.count === 'number'));
  });

  test('PUT /api/tags/:name mengganti nama dan merge tag tanpa duplikat', async () => {
    const item = await createItem({ tags: 'alpha, beta' });
    const other = await createItem({ tags: 'gamma, Beta' });

    const merged = await request(app)
      .put('/api/tags/alpha')
      .send({ name: 'gamma' })
      .expect(200);
    assert.equal(merged.body.updated, 1);

    const updatedItem = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.deepEqual(updatedItem.body.tags, ['gamma', 'beta']);

    const mergedBeta = await request(app)
      .put('/api/tags/beta')
      .send({ name: 'GAMMA' })
      .expect(200);
    assert.equal(mergedBeta.body.updated, 2);

    const firstAfter = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    const secondAfter = await request(app)
      .get(`/api/items/${other.id}`)
      .expect(200);
    assert.deepEqual(firstAfter.body.tags, ['GAMMA']);
    assert.deepEqual(secondAfter.body.tags, ['GAMMA']);

    const missing = await request(app)
      .put('/api/tags/tidak-ada')
      .send({ name: 'baru' })
      .expect(200);
    assert.equal(missing.body.updated, 0);
  });

  test('PUT /api/tags/:name memvalidasi nama baru', async () => {
    await request(app).put('/api/tags/alpha').send({}).expect(400);
    await request(app).put('/api/tags/alpha').send({ name: '   ' }).expect(400);
    await request(app)
      .put('/api/tags/alpha')
      .send({ name: 'a,b' })
      .expect(400);
  });

  test('DELETE /api/tags/:name melepas tag dari semua item', async () => {
    const first = await createItem({ tags: 'JS, Node' });
    const second = await createItem({ tags: 'js, React' });

    const response = await request(app).delete('/api/tags/js').expect(200);
    assert.equal(response.body.updated, 2);

    const firstAfter = await request(app)
      .get(`/api/items/${first.id}`)
      .expect(200);
    const secondAfter = await request(app)
      .get(`/api/items/${second.id}`)
      .expect(200);
    assert.deepEqual(firstAfter.body.tags, ['Node']);
    assert.deepEqual(secondAfter.body.tags, ['React']);

    const tags = await request(app).get('/api/tags').expect(200);
    assert.ok(!tags.body.some((tag) => tag.name.toLowerCase() === 'js'));

    const missing = await request(app)
      .delete('/api/tags/tidak-ada')
      .expect(200);
    assert.equal(missing.body.updated, 0);
  });
});
