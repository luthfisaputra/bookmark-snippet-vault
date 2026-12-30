const { after, afterEach, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool, resetDb } = require('./helpers/db');
const { createAuthenticatedUser, deleteUser } = require('./helpers/auth');

let testUser;
let client;

beforeEach(async () => {
  await resetDb();
  const auth = await createAuthenticatedUser(app, { isAdmin: true });
  testUser = auth.user;
  client = auth.client;
});

afterEach(async () => {
  if (testUser) {
    await deleteUser(testUser.id);
    testUser = null;
  }
  client = null;
});

after(() => pool.end());

test('semua endpoint terlindungi menolak permintaan tanpa sesi', async () => {
  const protectedRequests = [
    () => request(app).get('/api/items'),
    () =>
      request(app).post('/api/items').send({
        title: 'Item',
        type: 'bookmark',
        content: 'https://example.com',
      }),
    () => request(app).get('/api/items/1'),
    () => request(app).put('/api/items/1').send({}),
    () => request(app).patch('/api/items/1').send({}),
    () => request(app).delete('/api/items/1'),
    () => request(app).post('/api/items/1/restore'),
    () => request(app).get('/api/tags'),
    () => request(app).put('/api/tags/contoh').send({ name: 'baru' }),
    () => request(app).delete('/api/tags/contoh'),
    () => request(app).get('/api/link-preview?url=https://example.com'),
    () => request(app).get('/api/backup/export'),
    () => request(app).post('/api/backup/import').send({}),
    () => request(app).get('/api/auth/me'),
    () =>
      request(app)
        .post('/api/auth/change-password')
        .send({ currentPassword: 'old', newPassword: 'new-password-123' }),
    () => request(app).get('/api/invites'),
    () => request(app).post('/api/invites').send({}),
    () => request(app).delete('/api/invites/1'),
  ];

  for (const makeRequest of protectedRequests) {
    const response = await makeRequest().expect(401);
    assert.match(response.headers['content-type'], /application\/json/);
    assert.equal(JSON.stringify(response.body).includes('password_hash'), false);
  }
});

test('API tak dikenal tetap 404 JSON dan health tetap publik', async () => {
  await request(app)
    .get('/api/rute-tidak-dikenal')
    .expect('Content-Type', /application\/json/)
    .expect(404);
  await request(app)
    .post('/api/rute-tidak-dikenal')
    .send({})
    .expect('Content-Type', /application\/json/)
    .expect(404);

  const health = await request(app).get('/api/health').expect(200);
  assert.deepEqual(health.body, { status: 'ok', db: 'ok' });
});

test('respons API pengguna tidak pernah menyertakan password_hash', async () => {
  const responses = [];
  responses.push(await client.get('/api/auth/me').expect(200));

  const created = await client
    .post('/api/items')
    .send({
      title: 'Regresi auth',
      type: 'bookmark',
      content: 'https://example.com',
      tags: 'regresi',
    })
    .expect(201);
  responses.push(created);
  responses.push(await client.get('/api/items').expect(200));
  responses.push(await client.get(`/api/items/${created.body.id}`).expect(200));
  responses.push(await client.get('/api/tags').expect(200));
  responses.push(await client.get('/api/backup/export').expect(200));

  const invite = await client.post('/api/invites').send({}).expect(201);
  responses.push(invite);
  responses.push(await client.get('/api/invites').expect(200));
  responses.push(
    await client.delete(`/api/invites/${invite.body.invite.id}`).expect(200),
  );

  for (const response of responses) {
    assert.equal(JSON.stringify(response.body).includes('password_hash'), false);
  }
});
