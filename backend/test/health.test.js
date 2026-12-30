const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

require('./helpers/env');
const app = require('../src/app');
const db = require('../src/db');
const { pool } = require('../src/db');
const {
  cleanupExpiredAuthData,
  createSession,
} = require('../src/auth/session');
const { hashToken } = require('../src/auth/tokens');
const {
  createGracefulShutdown,
  startCleanupScheduler,
} = require('../src/server');

let userSequence = 0;
const createdUserIds = [];

async function createTestUser() {
  userSequence += 1;
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [
      `health-test-${Date.now()}-${userSequence}@bookmark-vault.invalid`,
      'test-password-hash',
      'Health Test',
    ],
  );
  createdUserIds.push(result.rows[0].id);
  return result.rows[0];
}

after(async () => {
  if (createdUserIds.length > 0) {
    await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [
      createdUserIds,
    ]);
  }
  await pool.end();
});

describe('Healthcheck database', () => {
  test('GET /api/health publik dan mengembalikan 200 saat DB sehat', async () => {
    const response = await request(app).get('/api/health').expect(200);

    assert.match(response.headers['content-type'], /application\/json/);
    assert.deepEqual(response.body, { status: 'ok', db: 'ok' });
  });

  test('GET /api/health mengembalikan 503 tanpa detail internal saat DB gagal', async () => {
    const original = db.testConnection;
    db.testConnection = async () => {
      throw new Error(
        'connect ECONNREFUSED password=db-secret token=health-secret',
      );
    };

    try {
      const response = await request(app).get('/api/health').expect(503);
      assert.deepEqual(response.body, { status: 'error', db: 'down' });
      assert.equal(JSON.stringify(response.body).includes('db-secret'), false);
      assert.equal(
        JSON.stringify(response.body).includes('health-secret'),
        false,
      );
      assert.equal(JSON.stringify(response.body).includes('ECONNREFUSED'), false);
    } finally {
      db.testConnection = original;
    }
  });
});

describe('Pembersihan sesi & token kedaluwarsa', () => {
  test('cleanupExpiredAuthData menghapus sesi dan token kedaluwarsa saja', async () => {
    const user = await createTestUser();

    const activeSession = await createSession(user.id);
    const expiredSession = await createSession(user.id);
    await pool.query(
      `UPDATE sessions
       SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute'
       WHERE token_hash = $1`,
      [expiredSession.tokenHash],
    );

    const activeTokenHash = hashToken(`active-token-${user.id}-${Date.now()}`);
    const expiredTokenHash = hashToken(
      `expired-token-${user.id}-${Date.now()}`,
    );
    await pool.query(
      `INSERT INTO auth_tokens (user_id, token_hash, type, expires_at)
       VALUES
         ($1, $2, 'verify_email', CURRENT_TIMESTAMP + INTERVAL '1 hour'),
         ($1, $3, 'reset_password', CURRENT_TIMESTAMP - INTERVAL '1 minute')`,
      [user.id, activeTokenHash, expiredTokenHash],
    );

    const result = await cleanupExpiredAuthData();
    assert.ok(result.sessions >= 1);
    assert.ok(result.tokens >= 1);

    const sessions = await pool.query(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id],
    );
    assert.deepEqual(
      sessions.rows.map((row) => row.token_hash),
      [activeSession.tokenHash],
    );

    const tokens = await pool.query(
      'SELECT token_hash FROM auth_tokens WHERE user_id = $1',
      [user.id],
    );
    assert.deepEqual(
      tokens.rows.map((row) => row.token_hash),
      [activeTokenHash],
    );
  });

  test('scheduler pembersihan memakai interval unref', () => {
    const timer = startCleanupScheduler({
      intervalMs: 60 * 60 * 1000,
      cleanup: async () => ({ sessions: 0, tokens: 0 }),
      logger: { error() {} },
    });

    try {
      assert.equal(timer.hasRef(), false);
    } finally {
      clearInterval(timer);
    }
  });
});

describe('Graceful shutdown', () => {
  test('menutup HTTP server dan pool database lalu keluar dengan kode 0', async () => {
    let serverClosed = false;
    let poolEnded = false;
    let exitCode = null;
    const timer = setInterval(() => {}, 60 * 1000);

    const shutdown = createGracefulShutdown({
      server: {
        close(callback) {
          serverClosed = true;
          callback();
        },
        closeIdleConnections() {},
      },
      databasePool: {
        async end() {
          poolEnded = true;
        },
      },
      timer,
      exit: (code) => {
        exitCode = code;
      },
      logger: { log() {}, error() {} },
    });

    await shutdown('SIGTERM');

    assert.equal(serverClosed, true);
    assert.equal(poolEnded, true);
    assert.equal(exitCode, 0);

    // Pemanggilan kedua tidak menutup pool dua kali.
    await shutdown('SIGINT');
    assert.equal(exitCode, 0);
  });
});

describe('Handler error global', () => {
  test('500 tidak membocorkan stack, query, atau secret ke klien dan log', async () => {
    const originalQuery = pool.query;
    const originalConsoleError = console.error;
    const logs = [];

    pool.query = async () => {
      throw new Error(
        'boom SELECT password FROM users WHERE token=client-secret-token password=client-secret-password cookie=vault_session=client-cookie',
      );
    };
    console.error = (...args) => {
      logs.push(args.map((arg) => String(arg)).join(' '));
    };

    try {
      const response = await request(app)
        .get('/api/items')
        .set('Cookie', 'vault_session=client-cookie')
        .expect(500);

      assert.deepEqual(response.body, { error: 'Internal server error.' });
      assert.equal(response.text.includes('    at '), false);
      assert.equal(response.text.includes('client-secret-token'), false);
      assert.equal(response.text.includes('client-secret-password'), false);
      assert.equal(response.text.includes('client-cookie'), false);

      const logText = logs.join('\n');
      assert.equal(logText.includes('client-secret-token'), false);
      assert.equal(logText.includes('client-secret-password'), false);
      assert.equal(logText.includes('client-cookie'), false);
    } finally {
      pool.query = originalQuery;
      console.error = originalConsoleError;
    }
  });
});
