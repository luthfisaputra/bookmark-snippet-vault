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

async function createItem(client, tags) {
  const response = await client
    .post('/api/items')
    .send({
      title: 'Item Uji Tag',
      type: 'bookmark',
      content: 'https://example.com',
      tags,
    })
    .expect(201);
  return response.body;
}

async function getItem(client, itemId) {
  const response = await client.get(`/api/items/${itemId}`).expect(200);
  return response.body;
}

after(() => pool.end());

describe('Tags API - autentikasi dan isolasi pemilik', () => {
  beforeEach(setupUsers);
  afterEach(cleanupUsers);

  test('tag hanya dihitung untuk pemilik dan endpoint menolak tanpa sesi', async () => {
    await createItem(clientA, 'shared, milik-a');
    await createItem(clientB, 'shared, milik-b');

    const tagsA = await clientA.get('/api/tags').expect(200);
    assert.deepEqual(
      tagsA.body.map((tag) => tag.name.toLowerCase()).sort(),
      ['milik-a', 'shared'],
    );
    assert.equal(
      tagsA.body.find((tag) => tag.name.toLowerCase() === 'shared').count,
      1,
    );

    const tagsB = await clientB.get('/api/tags').expect(200);
    assert.deepEqual(
      tagsB.body.map((tag) => tag.name.toLowerCase()).sort(),
      ['milik-b', 'shared'],
    );

    const anonymous = supertest(app);
    await anonymous.get('/api/tags').expect(401);
    await anonymous.put('/api/tags/shared').send({ name: 'baru' }).expect(401);
    await anonymous.delete('/api/tags/shared').expect(401);
    await anonymous.get('/api/health').expect(200);
  });

  test('rename, merge, dan hapus tag tidak menyentuh item user lain', async () => {
    const itemA1 = await createItem(clientA, 'alpha, beta');
    const itemA2 = await createItem(clientA, 'beta');
    const itemB = await createItem(clientB, 'alpha, beta');

    const renamed = await clientA
      .put('/api/tags/alpha')
      .send({ name: 'beta' })
      .expect(200);
    assert.equal(renamed.body.updated, 1);
    assert.deepEqual((await getItem(clientA, itemA1.id)).tags, ['beta']);
    assert.deepEqual((await getItem(clientA, itemA2.id)).tags, ['beta']);
    assert.deepEqual((await getItem(clientB, itemB.id)).tags, [
      'alpha',
      'beta',
    ]);

    const removed = await clientA.delete('/api/tags/beta').expect(200);
    assert.equal(removed.body.updated, 2);
    assert.deepEqual((await getItem(clientA, itemA1.id)).tags, []);
    assert.deepEqual((await getItem(clientA, itemA2.id)).tags, []);
    assert.deepEqual((await getItem(clientB, itemB.id)).tags, [
      'alpha',
      'beta',
    ]);

    const remainingTags = await clientB.get('/api/tags').expect(200);
    assert.deepEqual(
      remainingTags.body.map((tag) => tag.name.toLowerCase()).sort(),
      ['alpha', 'beta'],
    );
  });
});
