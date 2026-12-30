const { describe, test, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const { pool } = require('./helpers/db');
const { createSession } = require('../src/auth/session');
const { hashToken } = require('../src/auth/tokens');
const { getSentMessages, clearSentMessages } = require('../src/auth/mailer');

let admin;
let member;
let adminSession;
let memberSession;
let userSequence = 0;
let inviteIds = [];

async function createUser(isAdmin) {
  userSequence += 1;
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name, is_admin)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [
      `invite-test-${Date.now()}-${userSequence}@bookmark-vault.invalid`,
      'test-password-hash',
      'Invite Test',
      isAdmin,
    ],
  );
  return result.rows[0];
}

async function createInvite(status) {
  const result = await pool.query(
    `INSERT INTO invites (token_hash, email, created_by, expires_at)
     VALUES ($1, NULL, $2, CURRENT_TIMESTAMP + INTERVAL '7 days')
     RETURNING id`,
    [hashToken(`invite-${status}-${Date.now()}-${userSequence}`), admin.id],
  );
  const id = result.rows[0].id;
  inviteIds.push(id);

  if (status === 'used') {
    await pool.query(
      'UPDATE invites SET used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id],
    );
  } else if (status === 'expired') {
    await pool.query(
      "UPDATE invites SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE id = $1",
      [id],
    );
  } else if (status === 'revoked') {
    await pool.query(
      'UPDATE invites SET revoked_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id],
    );
  }

  return id;
}

function invitesRequest(method, path, session = adminSession) {
  return request(app)
    [method](`/api/invites${path}`)
    .set('Cookie', `vault_session=${session.token}`);
}

beforeEach(async () => {
  admin = await createUser(true);
  member = await createUser(false);
  adminSession = await createSession(admin.id);
  memberSession = await createSession(member.id);
  inviteIds = [];
  clearSentMessages();
});

afterEach(async () => {
  await pool.query('DELETE FROM invites WHERE id = ANY($1::integer[])', [inviteIds]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::integer[])', [
    [admin.id, member.id],
  ]);
});

after(() => pool.end());

describe('API undangan admin', () => {
  test('memerlukan sesi dan hak admin', async () => {
    await request(app).get('/api/invites').expect(401);

    const response = await invitesRequest('get', '/', memberSession).expect(403);
    assert.deepEqual(response.body, { error: 'Akses admin diperlukan.' });
  });

  test('membuat undangan, mengirim email, dan hanya menyimpan hash token', async () => {
    const response = await invitesRequest('post', '/')
      .send({ email: 'New.User@example.com' })
      .expect(201);
    inviteIds.push(response.body.invite.id);

    assert.equal(response.body.invite.email, 'new.user@example.com');
    assert.equal(response.body.invite.status, 'pending');
    assert.match(response.body.inviteUrl, /^http:\/\/localhost:3000\/\?invite=/);
    assert.equal(Object.hasOwn(response.body.invite, 'token_hash'), false);
    assert.equal(getSentMessages().length, 1);
    assert.equal(getSentMessages()[0].to, 'new.user@example.com');

    const token = new URL(response.body.inviteUrl).searchParams.get('invite');
    const storedInvite = await pool.query(
      'SELECT token_hash, email, expires_at FROM invites WHERE id = $1',
      [response.body.invite.id],
    );
    assert.equal(storedInvite.rows[0].token_hash, hashToken(token));
    assert.notEqual(storedInvite.rows[0].token_hash, token);
    assert.equal(storedInvite.rows[0].email, 'new.user@example.com');
    const expiresInMs =
      new Date(storedInvite.rows[0].expires_at).getTime() - Date.now();
    assert.ok(
      expiresInMs > 7 * 24 * 60 * 60 * 1000 - 1000 &&
        expiresInMs <= 7 * 24 * 60 * 60 * 1000,
    );
  });

  test('daftar undangan tidak menyertakan token_hash dan mengembalikan status', async () => {
    const statuses = ['pending', 'used', 'expired', 'revoked'];
    for (const status of statuses) {
      await createInvite(status);
    }

    const response = await invitesRequest('get', '/').expect(200);
    const invites = response.body.invites;
    assert.deepEqual(
      statuses.map(
        (status) =>
          invites.find((invite) => invite.status === status)?.status,
      ),
      statuses,
    );
    assert.ok(invites.every((invite) => !Object.hasOwn(invite, 'token_hash')));
  });

  test('hanya undangan pending dapat dicabut', async () => {
    const created = await invitesRequest('post', '/').send({}).expect(201);
    const id = created.body.invite.id;
    inviteIds.push(id);

    const revoked = await invitesRequest('delete', `/${id}`).expect(200);
    assert.equal(revoked.body.invite.status, 'revoked');
    assert.ok(revoked.body.invite.revoked_at);
    await invitesRequest('delete', `/${id}`).expect(404);
  });

  test('undangan used, expired, atau revoked tidak dapat dicabut lagi', async () => {
    for (const status of ['used', 'expired', 'revoked']) {
      const id = await createInvite(status);
      await invitesRequest('delete', `/${id}`).expect(404);
    }
  });

  test('menolak email tidak valid dan ID undangan tidak valid/tidak ditemukan', async () => {
    await invitesRequest('post', '/')
      .send({ email: 'bukan-email' })
      .expect(400);
    await invitesRequest('delete', '/abc').expect(404);
    await invitesRequest('delete', '/999999999').expect(404);

    const malformed = await request(app)
      .post('/api/invites')
      .set('Cookie', `vault_session=${adminSession.token}`)
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400);
    assert.deepEqual(malformed.body, {
      error: 'Isi permintaan harus berupa JSON yang valid.',
    });
  });
});
