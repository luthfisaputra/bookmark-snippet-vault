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
      title: 'Contoh Bookmark',
      type: 'bookmark',
      content: 'https://example.com',
      tags: '',
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body;
}

function basePut(overrides = {}) {
  return {
    title: 'Contoh Bookmark',
    type: 'bookmark',
    content: 'https://example.com',
    tags: '',
    ...overrides,
  };
}

after(() => pool.end());

describe('Items API - catatan bookmark (notes)', () => {
  beforeEach(setupAuthenticatedTest);
  afterEach(teardownAuthenticatedTest);

  test('POST menyimpan notes yang diisi dan merapikan spasi', async () => {
    const item = await createItem({ notes: '  Catatan penting  ' });
    assert.equal(item.notes, 'Catatan penting');

    const detail = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.ok(Object.hasOwn(detail.body, 'notes'));
    assert.equal(detail.body.notes, 'Catatan penting');
  });

  test('POST menyimpan notes kosong, spasi, null, atau tidak dikirim sebagai null', async () => {
    const empty = await createItem({ notes: '' });
    assert.equal(empty.notes, null);

    const whitespace = await createItem({ notes: '   \n\t  ' });
    assert.equal(whitespace.notes, null);

    const explicitNull = await createItem({ notes: null });
    assert.equal(explicitNull.notes, null);

    const missing = await createItem();
    assert.ok(Object.hasOwn(missing, 'notes'));
    assert.equal(missing.notes, null);

    const list = await request(app).get('/api/items').expect(200);
    assert.ok(list.body.every((row) => Object.hasOwn(row, 'notes')));
  });

  test('PUT mengubah, mempertahankan, dan mengosongkan notes', async () => {
    const item = await createItem({ notes: 'Catatan awal' });

    const updated = await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ title: 'Diubah', notes: '  Catatan baru  ' }))
      .expect(200);
    assert.equal(updated.body.notes, 'Catatan baru');

    const kept = await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ title: 'Tanpa notes' }))
      .expect(200);
    assert.equal(kept.body.notes, 'Catatan baru');

    const clearedEmpty = await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ notes: '   ' }))
      .expect(200);
    assert.equal(clearedEmpty.body.notes, null);

    await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ notes: 'Isi lagi' }))
      .expect(200);

    const clearedNull = await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ notes: null }))
      .expect(200);
    assert.equal(clearedNull.body.notes, null);
  });

  test('batas 1000 karakter diterima, lebih dari 1000 ditolak', async () => {
    const exactly = 'a'.repeat(1000);
    const item = await createItem({ notes: exactly });
    assert.equal(item.notes.length, 1000);

    const padded = `  ${'b'.repeat(1000)}  `;
    const trimmed = await createItem({ notes: padded });
    assert.equal(trimmed.notes.length, 1000);

    await request(app)
      .post('/api/items')
      .send({
        title: 'Terlalu panjang',
        type: 'bookmark',
        content: 'https://example.com',
        notes: 'c'.repeat(1001),
      })
      .expect(400);

    await request(app)
      .put(`/api/items/${item.id}`)
      .send(basePut({ notes: 'd'.repeat(1001) }))
      .expect(400);
  });

  test('tipe notes tidak valid menghasilkan 400 pada POST dan PUT', async () => {
    const invalidValues = [123, true, ['a'], { text: 'a' }];

    for (const notes of invalidValues) {
      await request(app)
        .post('/api/items')
        .send({
          title: 'Invalid',
          type: 'bookmark',
          content: 'https://example.com',
          notes,
        })
        .expect(400);
    }

    const item = await createItem({ notes: 'Tetap' });

    for (const notes of invalidValues) {
      await request(app)
        .put(`/api/items/${item.id}`)
        .send(basePut({ notes }))
        .expect(400);
    }

    const detail = await request(app)
      .get(`/api/items/${item.id}`)
      .expect(200);
    assert.equal(detail.body.notes, 'Tetap');
  });
});
