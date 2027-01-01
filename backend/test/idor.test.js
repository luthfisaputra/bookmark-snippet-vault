const {
  describe,
  test,
  beforeEach,
  afterEach,
  after,
} = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool, resetDb } = require('./helpers/db');
const {
  createAuthenticatedUser,
  deleteUser,
} = require('./helpers/auth');

let userA;
let userB;
let clientA;
let clientB;

async function createItem(client, title, fields = {}) {
  const payload = {
    title,
    type: 'bookmark',
    content: `https://example.invalid/${encodeURIComponent(title)}`,
    tags: '',
    ...fields,
  };
  if (Array.isArray(payload.tags)) {
    payload.tags = payload.tags.join(', ');
  }
  const result = await client.post('/api/items').send(payload).expect(201);
  return result.body;
}

async function setup() {
  await resetDb();
  const a = await createAuthenticatedUser(app);
  const b = await createAuthenticatedUser(app);
  userA = a.user;
  userB = b.user;
  clientA = a.client;
  clientB = b.client;
}

async function cleanup() {
  if (userA) await deleteUser(userA.id);
  if (userB) await deleteUser(userB.id);
  userA = null;
  userB = null;
  clientA = null;
  clientB = null;
}

after(() => pool.end());

describe('IDOR menyeluruh: items, tags, dan backup', () => {
  beforeEach(setup);
  afterEach(cleanup);

  test('items: list, search, filter, detail, PUT, PATCH, trash, restore, dan hapus permanen hanya untuk pemilik', async () => {
    const itemA = await createItem(clientA, 'Rahasia A', {
      tags: ['alpha-only'],
      favorite: true,
      notes: 'privat-a',
    });
    const archivedA = await createItem(clientA, 'Arsip A', {
      tags: ['alpha-only'],
      archived: true,
    });
    const trashedA = await createItem(clientA, 'Sampah A', {
      tags: ['alpha-only'],
    });
    await clientA.delete(`/api/items/${trashedA.id}`).expect(200);
    const itemB = await createItem(clientB, 'Rahasia B', {
      tags: ['beta-only'],
    });

    const listB = await clientB.get('/api/items').expect(200);
    assert.deepEqual(
      listB.body.map((item) => item.id),
      [itemB.id],
    );
    assert.equal(listB.headers['x-total-count'], '1');
    assert.ok(!JSON.stringify(listB.body).includes('Rahasia A'));
    assert.ok(!JSON.stringify(listB.body).includes('Arsip A'));
    assert.ok(!JSON.stringify(listB.body).includes('Sampah A'));

    for (const query of [
      { search: 'Rahasia A' },
      { tag: 'alpha-only' },
      { favorite: 'true' },
      { archived: 'true' },
      { trashed: 'true' },
      { type: 'snippet' },
    ]) {
      const result = await clientB.get('/api/items').query(query).expect(200);
      assert.deepEqual(result.body, []);
      assert.equal(result.headers['x-total-count'], '0');
      assert.ok(!JSON.stringify(result.body).includes('Rahasia A'));
    }

    for (const target of [itemA, archivedA, trashedA]) {
      await clientB.get(`/api/items/${target.id}`).expect(404);
      await clientB
        .put(`/api/items/${target.id}`)
        .send({
          title: 'Hacked',
          type: 'bookmark',
          content: 'https://evil.invalid',
          tags: 'hacked',
        })
        .expect(404);
      await clientB
        .patch(`/api/items/${target.id}`)
        .send({ favorite: true })
        .expect(404);
      await clientB.delete(`/api/items/${target.id}`).expect(404);
      await clientB.delete(`/api/items/${target.id}?permanent=true`).expect(404);
    }
    await clientB.post(`/api/items/${itemA.id}/restore`).expect(404);
    await clientB.post(`/api/items/${archivedA.id}/restore`).expect(404);
    await clientB.post(`/api/items/${trashedA.id}/restore`).expect(404);

    const spoofed = await clientB.post('/api/items').send({
      title: 'Milik B',
      type: 'snippet',
      content: 'console.log(1);',
      tags: 'beta-only',
      user_id: userA.id,
    });
    assert.equal(spoofed.status, 201);
    assert.equal(spoofed.body.user_id, userB.id);

    const storedA = await pool.query(
      `SELECT id, user_id, title, tags, favorite, archived, notes, deleted_at
       FROM vault_items
       WHERE user_id = $1
       ORDER BY id ASC`,
      [userA.id],
    );
    assert.equal(storedA.rowCount, 3);
    const [rowItem, rowArchived, rowTrashed] = storedA.rows;
    assert.deepEqual(rowItem.tags, ['alpha-only']);
    assert.equal(rowItem.title, 'Rahasia A');
    assert.equal(rowItem.favorite, true);
    assert.equal(rowItem.archived, false);
    assert.equal(rowItem.notes, 'privat-a');
    assert.equal(rowItem.deleted_at, null);
    assert.equal(rowArchived.title, 'Arsip A');
    assert.equal(rowArchived.archived, true);
    assert.equal(rowArchived.deleted_at, null);
    assert.equal(rowTrashed.title, 'Sampah A');
    assert.ok(rowTrashed.deleted_at);
    assert.ok(storedA.rows.every((row) => row.user_id === userA.id));

    const activeA = await clientA.get('/api/items').expect(200);
    assert.deepEqual(
      activeA.body.map((item) => item.id),
      [itemA.id],
    );
    const archivedListA = await clientA
      .get('/api/items')
      .query({ archived: 'true' })
      .expect(200);
    assert.deepEqual(
      archivedListA.body.map((item) => item.id),
      [archivedA.id],
    );
    const trashA = await clientA
      .get('/api/items')
      .query({ trashed: 'true' })
      .expect(200);
    assert.deepEqual(
      trashA.body.map((item) => item.id),
      [trashedA.id],
    );
    const exportA = await clientA.get('/api/backup/export').expect(200);
    assert.deepEqual(
      exportA.body.items.map((item) => item.id),
      [itemA.id, archivedA.id, trashedA.id],
    );
  });

  test('tags: GET, PUT rename/merge, dan DELETE hanya memengaruhi tag pemilik', async () => {
    const itemA1 = await createItem(clientA, 'Item tag A1', {
      tags: ['shared-tag', 'only-a'],
    });
    const itemA2 = await createItem(clientA, 'Item tag A2', {
      tags: ['shared-tag'],
    });
    const itemB = await createItem(clientB, 'Item tag B', {
      tags: ['shared-tag', 'only-b'],
    });

    const tagsB = await clientB.get('/api/tags').expect(200);
    assert.deepEqual(
      tagsB.body.map((tag) => tag.name).sort(),
      ['only-b', 'shared-tag'],
    );
    assert.equal(
      tagsB.body.find((tag) => tag.name === 'shared-tag').count,
      1,
    );
    assert.ok(!JSON.stringify(tagsB.body).includes('only-a'));

    const renameMissing = await clientB
      .put('/api/tags/only-a')
      .send({ name: 'stolen' })
      .expect(200);
    assert.equal(renameMissing.body.updated, 0);
    const deleteMissing = await clientB.delete('/api/tags/only-a').expect(200);
    assert.equal(deleteMissing.body.updated, 0);
    const tagsBAfterNoop = await clientB.get('/api/tags').expect(200);
    assert.ok(!JSON.stringify(tagsBAfterNoop.body).includes('stolen'));

    const [afterNoopA1, afterNoopA2] = await Promise.all([
      clientA.get(`/api/items/${itemA1.id}`).expect(200),
      clientA.get(`/api/items/${itemA2.id}`).expect(200),
    ]);
    assert.deepEqual(afterNoopA1.body.tags, ['shared-tag', 'only-a']);
    assert.deepEqual(afterNoopA2.body.tags, ['shared-tag']);

    const renameShared = await clientB
      .put('/api/tags/shared-tag')
      .send({ name: 'renamed-b' })
      .expect(200);
    assert.equal(renameShared.body.updated, 1);
    const [afterRenameA1, afterRenameA2, afterRenameB] = await Promise.all([
      clientA.get(`/api/items/${itemA1.id}`).expect(200),
      clientA.get(`/api/items/${itemA2.id}`).expect(200),
      clientB.get(`/api/items/${itemB.id}`).expect(200),
    ]);
    assert.deepEqual(afterRenameA1.body.tags, ['shared-tag', 'only-a']);
    assert.deepEqual(afterRenameA2.body.tags, ['shared-tag']);
    assert.deepEqual(afterRenameB.body.tags, ['renamed-b', 'only-b']);

    const deleteRenamed = await clientB
      .delete('/api/tags/renamed-b')
      .expect(200);
    assert.equal(deleteRenamed.body.updated, 1);
    const afterDeleteB = await clientB.get(`/api/items/${itemB.id}`).expect(200);
    assert.deepEqual(afterDeleteB.body.tags, ['only-b']);

    const tagsA = await clientA.get('/api/tags').expect(200);
    assert.deepEqual(
      tagsA.body.map((tag) => ({ name: tag.name, count: tag.count })),
      [
        { name: 'only-a', count: 1 },
        { name: 'shared-tag', count: 2 },
      ],
    );
    const [finalA1, finalA2] = await Promise.all([
      clientA.get(`/api/items/${itemA1.id}`).expect(200),
      clientA.get(`/api/items/${itemA2.id}`).expect(200),
    ]);
    assert.deepEqual(finalA1.body.tags, ['shared-tag', 'only-a']);
    assert.deepEqual(finalA2.body.tags, ['shared-tag']);
  });

  test('backup: export, merge, dan replace hanya membaca/mengubah data pemanggil', async () => {
    const itemA = await createItem(clientA, 'Tetap A', {
      notes: 'privat-a',
      tags: ['tag-a'],
    });
    const archivedA = await createItem(clientA, 'Arsip A', {
      notes: 'arsip-a',
      archived: true,
    });
    const trashedA = await createItem(clientA, 'Sampah A', {
      notes: 'sampah-a',
    });
    await clientA.delete(`/api/items/${trashedA.id}`).expect(200);
    const itemB = await createItem(clientB, 'Tetap B', {
      notes: 'privat-b',
      tags: ['tag-b'],
    });

    const exportedA = await clientA.get('/api/backup/export').expect(200);
    assert.equal(exportedA.body.version, 1);
    assert.deepEqual(
      exportedA.body.items.map((item) => item.id),
      [itemA.id, archivedA.id, trashedA.id],
    );
    assert.ok(exportedA.body.items.every((item) => item.user_id === userA.id));
    const exportedARendered = JSON.stringify(exportedA.body);
    assert.ok(!exportedARendered.includes('Tetap B'));
    assert.ok(!exportedARendered.includes('privat-b'));
    assert.ok(!exportedARendered.includes('tag-b'));

    const exportedB = await clientB.get('/api/backup/export').expect(200);
    assert.deepEqual(
      exportedB.body.items.map((item) => item.id),
      [itemB.id],
    );
    assert.ok(exportedB.body.items.every((item) => item.user_id === userB.id));
    assert.ok(!JSON.stringify(exportedB.body).includes('privat-a'));

    const merge = await clientA
      .post('/api/backup/import')
      .send({
        mode: 'merge',
        items: [
          {
            id: itemB.id,
            user_id: userB.id,
            title: 'Impor A',
            type: 'snippet',
            content: 'safe text',
            tags: ['from-a'],
            favorite: false,
            notes: 'dari-a',
          },
        ],
      })
      .expect(200);
    assert.deepEqual(merge.body, { mode: 'merge', imported: 1 });

    const stateB = await pool.query(
      'SELECT user_id, title, notes, tags FROM vault_items WHERE id = $1',
      [itemB.id],
    );
    assert.deepEqual(stateB.rows[0], {
      user_id: userB.id,
      title: 'Tetap B',
      notes: 'privat-b',
      tags: ['tag-b'],
    });
    const importedA = await pool.query(
      'SELECT id, user_id FROM vault_items WHERE user_id = $1 AND title = $2',
      [userA.id, 'Impor A'],
    );
    assert.equal(importedA.rowCount, 1);
    assert.equal(importedA.rows[0].user_id, userA.id);
    assert.notEqual(importedA.rows[0].id, itemB.id);

    const replaceA = await clientA
      .post('/api/backup/import')
      .send({
        mode: 'replace',
        items: [
          {
            id: itemB.id,
            user_id: userB.id,
            title: 'Pengganti A',
            type: 'bookmark',
            content: 'https://replacement.invalid',
            tags: [],
          },
        ],
      })
      .expect(200);
    assert.deepEqual(replaceA.body, { mode: 'replace', imported: 1 });

    const rowsAfterReplaceA = await pool.query(
      'SELECT user_id, title FROM vault_items ORDER BY user_id, title',
    );
    assert.deepEqual(rowsAfterReplaceA.rows, [
      { user_id: userA.id, title: 'Pengganti A' },
      { user_id: userB.id, title: 'Tetap B' },
    ]);
    const replacementA = await pool.query(
      'SELECT id FROM vault_items WHERE user_id = $1 AND title = $2',
      [userA.id, 'Pengganti A'],
    );
    assert.equal(replacementA.rowCount, 1);

    await clientB
      .post('/api/backup/import')
      .send({
        mode: 'replace',
        items: [
          {
            id: replacementA.rows[0].id,
            user_id: userA.id,
            title: 'Pengganti B',
            type: 'bookmark',
            content: 'https://replacement-b.invalid',
            tags: [],
          },
        ],
      })
      .expect(200);

    const finalRows = await pool.query(
      'SELECT user_id, title FROM vault_items ORDER BY user_id, title',
    );
    assert.deepEqual(finalRows.rows, [
      { user_id: userA.id, title: 'Pengganti A' },
      { user_id: userB.id, title: 'Pengganti B' },
    ]);
  });
});
