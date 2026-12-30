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

function makeImportItem(overrides = {}) {
  return {
    id: 999999,
    title: 'Item Impor',
    type: 'bookmark',
    content: 'https://example.com/import',
    tags: ['impor'],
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

async function createItem(client, title, overrides = {}) {
  const response = await client
    .post('/api/items')
    .send({
      title,
      type: 'bookmark',
      content: `https://example.com/${title.toLowerCase().replaceAll(' ', '-')}`,
      tags: '',
      ...overrides,
    })
    .expect(201);
  return response.body;
}

async function getAllRows() {
  const result = await pool.query('SELECT * FROM vault_items ORDER BY id ASC');
  return result.rows;
}

after(() => pool.end());

describe('Backup API - autentikasi dan isolasi pemilik', () => {
  beforeEach(setupUsers);
  afterEach(cleanupUsers);

  test('export hanya memuat item pemilik, termasuk arsip dan sampah', async () => {
    const activeA = await createItem(clientA, 'Aktif A');
    const archivedA = await createItem(clientA, 'Arsip A', { archived: true });
    const trashedA = await createItem(clientA, 'Sampah A');
    await clientA.delete(`/api/items/${trashedA.id}`).expect(200);
    const itemB = await createItem(clientB, 'Milik B');

    const response = await clientA.get('/api/backup/export').expect(200);

    assert.equal(response.body.version, 1);
    assert.ok(!Number.isNaN(new Date(response.body.exportedAt).getTime()));
    assert.deepEqual(
      response.body.items.map((item) => item.id),
      [activeA.id, archivedA.id, trashedA.id],
    );
    assert.ok(response.body.items.some((item) => item.archived));
    assert.ok(response.body.items.some((item) => item.deleted_at));
    assert.ok(!response.body.items.some((item) => item.id === itemB.id));
  });

  test('replace menghapus dan mengganti item A tanpa mengubah item B', async () => {
    const oldA = await createItem(clientA, 'Lama A');
    const itemB = await createItem(clientB, 'Tetap B', { archived: true });
    const beforeB = await pool.query(
      'SELECT * FROM vault_items WHERE id = $1 AND user_id = $2',
      [itemB.id, userB.id],
    );
    const importItem = makeImportItem({ title: 'Baru A' });

    await clientA
      .post('/api/backup/import')
      .send({ mode: 'replace', items: [importItem] })
      .expect(200);

    const rows = await getAllRows();
    assert.equal(rows.length, 2);
    assert.ok(!rows.some((row) => row.id === oldA.id));
    assert.deepEqual(
      rows.filter((row) => row.user_id === userA.id).map((row) => row.title),
      ['Baru A'],
    );
    assert.deepEqual(
      rows.find((row) => row.user_id === userB.id),
      beforeB.rows[0],
    );
  });

  test('merge mengabaikan id dan user_id payload serta selalu menetapkan pemilik A', async () => {
    const itemB = await createItem(clientB, 'Aman B');
    const item = makeImportItem({
      id: itemB.id,
      user_id: userB.id,
      title: 'Impor A',
    });

    await clientA
      .post('/api/backup/import')
      .send({ mode: 'merge', items: [item] })
      .expect(200);

    const rows = await getAllRows();
    const imported = rows.find((row) => row.title === 'Impor A');
    assert.ok(imported);
    assert.equal(imported.user_id, userA.id);
    assert.notEqual(imported.id, itemB.id);
    assert.equal(
      rows.filter((row) => row.user_id === userA.id).length,
      1,
    );
    assert.equal(
      rows.find((row) => row.id === itemB.id && row.user_id === userB.id)
        .title,
      'Aman B',
    );
  });

  test('import invalid dan permintaan tanpa sesi tidak mengubah database', async () => {
    const itemA = await createItem(clientA, 'Tetap A');
    const itemB = await createItem(clientB, 'Tetap B');
    const before = await getAllRows();

    await clientA
      .post('/api/backup/import')
      .send({
        mode: 'replace',
        items: [
          makeImportItem({ title: 'Valid tetapi tidak boleh tersimpan' }),
          makeImportItem({ title: '' }),
        ],
      })
      .expect(400);

    const afterInvalid = await getAllRows();
    assert.deepEqual(afterInvalid, before);
    assert.equal(afterInvalid.some((row) => row.id === itemA.id), true);
    assert.equal(afterInvalid.some((row) => row.id === itemB.id), true);

    const anonymous = supertest(app);
    await anonymous.get('/api/backup/export').expect(401);
    await anonymous
      .post('/api/backup/import')
      .send({ mode: 'merge', items: [makeImportItem()] })
      .expect(401);
    assert.deepEqual(await getAllRows(), before);
  });
});
