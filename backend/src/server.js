const config = require('./config');
const app = require('./app');
const { pool } = require('./db');
const { cleanupExpiredAuthData } = require('./auth/session');

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

function startCleanupScheduler({
  intervalMs = CLEANUP_INTERVAL_MS,
  cleanup = cleanupExpiredAuthData,
  logger = console,
} = {}) {
  const timer = setInterval(() => {
    Promise.resolve()
      .then(() => cleanup())
      .catch((error) => {
        const code =
          typeof error?.code === 'string' && error.code.trim()
            ? error.code.trim()
            : 'CLEANUP_ERROR';
        logger.error(`Pembersihan data kedaluwarsa gagal (${code}).`);
      });
  }, intervalMs);

  timer.unref();
  return timer;
}

function createGracefulShutdown({
  server,
  databasePool = pool,
  timer = null,
  exit = (code) => process.exit(code),
  logger = console,
  timeoutMs = 10000,
} = {}) {
  let shuttingDown = false;

  return function shutdown(signal = 'SIGTERM') {
    if (shuttingDown) {
      return Promise.resolve();
    }
    shuttingDown = true;

    if (timer) {
      clearInterval(timer);
    }

    logger.log(`${signal} received, shutting down server...`);

    return new Promise((resolve) => {
      let finished = false;
      let forceTimer = null;

      const finish = async (statusCode = 0) => {
        if (finished) {
          return;
        }
        finished = true;
        if (forceTimer) {
          clearTimeout(forceTimer);
          forceTimer = null;
        }

        try {
          await databasePool.end();
        } catch (error) {
          statusCode = 1;
          const code =
            typeof error?.code === 'string' && error.code.trim()
              ? error.code.trim()
              : 'POOL_CLOSE_ERROR';
          logger.error(`Gagal menutup pool database (${code}).`);
        }

        exit(statusCode);
        resolve();
      };

      forceTimer = setTimeout(() => {
        logger.error('Graceful shutdown timeout, memaksa proses berhenti.');
        finish(1);
      }, timeoutMs);

      try {
        server.close((error) => {
          finish(error ? 1 : 0);
        });
        if (typeof server.closeIdleConnections === 'function') {
          server.closeIdleConnections();
        }
      } catch {
        finish(1);
      }
    });
  };
}

function startServer() {
  const server = app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
  const cleanupTimer = startCleanupScheduler();
  const shutdown = createGracefulShutdown({ server, timer: cleanupTimer });

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  CLEANUP_INTERVAL_MS,
  startCleanupScheduler,
  createGracefulShutdown,
  startServer,
};
