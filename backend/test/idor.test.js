const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool, resetDb } = require('./helpers/db');
const { createAuthenticatedUser, deleteUser } = require('./helpers/auth');

let userA;
let userB;
let clientA;
let clientB;

async function createItem(client, title, fields = {}) {
  if (Array.isArray(fields.tags)) fields.tags = fields.tags.join(', ');
  const result = await client.post('/api/items').send({
    title,
    type: 'bookmark',
    content: `https://example.invalid/${encodeURIComponent(title)}`,
    tags: '',
    ...fields,
  }).expect(201);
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
  userA = userB = clientA = clientB = null;
}

after(() => pool.end());

describe('IDOR menyeluruh: items, tags, dan backup', () => {
  beforeEach(setup);
  afterEach(cleanup);

  test('GET, search, filter, PUT, PATCH, DELETE, permanent delete, dan restore hanya mengakses pemilik', async () => {
    const itemA = await createItem(clientA, 'Rahasia A', { tags: ['alpha-only'], favorite: false });
    const itemB = await createItem(clientB, 'Rahasia B', { tags: ['beta-only'] });

    const listB = await clientB.get('/api/items').expect(200);
    assert.deepEqual(listB.body.map((item) => item.id), [itemB.id]);
    for (const query of [
      { search: 'Rahasia A' }, { tag: 'alpha-only' }, { type: 'snippet' },
      { favorite: 'true' }, { archived: 'true' }, { trashed: 'true' },
    ]) {
      const result = await clientB.get('/api/items').query(query).expect(200);
      assert.ok(!JSON.stringify(result.body).includes('Rahasia A'));
      assert.equal(result.headers['x-total-count'], '0');
    }
    await clientB.get(`/api/items/${itemA.id}`).expect(404);
    await clientB.put(`/api/items/${itemA.id}`).send({ title: 'Hacked', type: 'bookmark', content: 'https://evil.invalid', tags: 'hacked' }).expect(404);
    await clientB.patch(`/api/items/${itemA.id}`).send({ favorite: true }).expect(404);
    await clientB.delete(`/api/items/${itemA.id}`).expect(404);
    await clientB.delete(`/api/items/${itemA.id}?permanent=true`).expect(404);
    await clientA.delete(`/api/items/${itemA.id}`).expect(200);
    await clientB.post(`/api/items/${itemA.id}/restore`).expect(404);
    await clientB.delete(`/api/items/${itemB.id}`).expect(200);
    await clientB.post(`/api/items/${itemB.id}/restore`).expect(200);

    const stored = await pool.query('SELECT user_id, title, tags, favorite, deleted_at FROM vault_items WHERE id = $1', [itemA.id]);
    assert.equal(stored.rows[0].user_id, userA.id);
    assert.equal(stored.rows[0].title, 'Rahasia A');
    assert.deepEqual(stored.rows[0].tags, ['alpha-only']);
    assert.equal(stored.rows[0].favorite, false);
    assert.ok(stored.rows[0].deleted_at);
  });

  test('GET/PUT/DELETE tags tidak mengungkap atau mengubah tag user lain', async () => {
    const itemA = await createItem(clientA, 'Item tag A', { tags: ['shared-tag', 'only-a'] });
    const itemB = await createItem(clientB, 'Item tag B', { tags: ['shared-tag', 'only-b'] });
    const tagsB = await clientB.get('/api/tags').expect(200);
    assert.deepEqual(tagsB.body.map((tag) => tag.name).sort(), ['only-b', 'shared-tag']);
    assert.ok(!JSON.stringify(tagsB.body).includes('only-a'));

    await clientB.put('/api/tags/only-a').send({ name: 'stolen' }).expect(200);
    await clientB.delete('/api/tags/only-a').expect(200);
    await clientB.put('/api/tags/shared-tag').send({ name: 'renamed-b' }).expect(200);
    const [afterA, afterB] = await Promise.all([
      clientA.get(`/api/items/${itemA.id}`).expect(200),
      clientB.get(`/api/items/${itemB.id}`).expect(200),
    ]);
    assert.deepEqual(afterA.body.tags, ['shared-tag', 'only-a']);
    assert.deepEqual(afterB.body.tags, ['renamed-b', 'only-b']);
  });

  test('backup export, merge, dan replace hanya memengaruhi user pemanggil', async () => {
    const itemA = await createItem(clientA, 'Tetap A', { notes: 'privat-a' });
    const itemB = await createItem(clientB, 'Tetap B', { notes: 'privat-b' });
    const exportedA = await clientA.get('/api/backup/export').expect(200);
    assert.deepEqual(exportedA.body.items.map((item) => item.id), [itemA.id]);
    assert.ok(!JSON.stringify(exportedA.body).includes('privat-b'));

    const malicious = { id: itemB.id, user_id: userB.id, title: 'Impor A', type: 'snippet', content: 'safe text', tags: ['from-a'], favorite: false };
    await clientA.post('/api/backup/import').send({ mode: 'merge', items: [malicious] }).expect(200);
    const stateB = await pool.query('SELECT user_id, title, notes FROM vault_items WHERE id = $1', [itemB.id]);
    assert.deepEqual(stateB.rows[0], { user_id: userB.id, title: 'Tetap B', notes: 'privat-b' });

    await clientA.post('/api/backup/import').send({ mode: 'replace', items: [{ title: 'Pengganti A', type: 'bookmark', content: 'https://replacement.invalid', tags: [] }] }).expect(200);
    const rows = await pool.query('SELECT user_id, title FROM vault_items ORDER BY user_id, title');
    assert.deepEqual(rows.rows, [
      { user_id: userA.id, title: 'Pengganti A' },
      { user_id: userB.id, title: 'Tetap B' },
    ]);
  });
});
