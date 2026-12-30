const path = require('path');
const cors = require('cors');
const express = require('express');
const config = require('./config');
const db = require('./db');
const itemsRouter = require('./routes/items');
const tagsRouter = require('./routes/tags');
const linkPreviewRouter = require('./routes/linkPreview');
const backupRouter = require('./routes/backup');
const authRouter = require('./routes/auth');
const invitesRouter = require('./routes/invites');
const { requireAuth } = require('./middleware/requireAuth');
const { securityHeaders, originCheck } = require('./security');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(securityHeaders());

if (config.nodeEnv !== 'production' && config.corsOrigins.length > 0) {
  app.use(
    cors({
      origin: config.corsOrigins,
      exposedHeaders: ['X-Total-Count'],
    }),
  );
}

app.use('/api', originCheck());
app.use(express.json({ limit: '2mb' }));

app.use('/api/items', requireAuth, itemsRouter);
app.use('/api/tags', requireAuth, tagsRouter);
app.use('/api/link-preview', requireAuth, linkPreviewRouter);
app.use('/api/backup', requireAuth, backupRouter);
app.use('/api/auth', authRouter);
app.use('/api/invites', invitesRouter);

app.get('/api/health', async (req, res) => {
  try {
    await db.testConnection();
    return res.status(200).json({ status: 'ok', db: 'ok' });
  } catch {
    // Detail error database tidak boleh bocor ke klien.
    return res.status(503).json({ status: 'error', db: 'down' });
  }
});

// Keep unknown API routes as JSON instead of falling through to static files.
app.use('/api', (req, res) => {
  const invitePath = req.path === '/invites' || req.path.startsWith('/invites/');
  res.status(404).json({
    error: invitePath ? 'Undangan tidak ditemukan.' : 'Not found.',
  });
});

const frontendDir = path.resolve(__dirname, '../../frontend');
const serviceWorkerPath = path.join(frontendDir, 'sw.js');

app.use(
  express.static(frontendDir, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.webmanifest')) {
        res.setHeader(
          'Content-Type',
          'application/manifest+json; charset=utf-8',
        );
      } else if (filePath === serviceWorkerPath) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

function sanitizeErrorMessage(rawMessage) {
  const message = typeof rawMessage === 'string' ? rawMessage : '';
  return message
    .replace(
      /(token|password|pass|secret|cookie|authorization|session|invite)(\s*["']?\s*[:=]\s*|\s+)[^\s&"',;]+/gi,
      '$1$2[REDACTED]',
    )
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .slice(0, 500);
}

function logServerError(error) {
  const name =
    typeof error?.name === 'string' && error.name.trim()
      ? error.name.trim().slice(0, 80)
      : 'Error';
  const code =
    typeof error?.code === 'string' && error.code.trim()
      ? error.code.trim().slice(0, 80)
      : '';
  const message = sanitizeErrorMessage(error?.message);
  console.error(
    `Unexpected server error${code ? ` (${code})` : ''}: ${name}${
      message ? `: ${message}` : ''
    }`,
  );
}

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const invitePath =
    req.path === '/api/invites' || req.path.startsWith('/api/invites/');
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: invitePath
        ? 'Isi permintaan harus berupa JSON yang valid.'
        : 'Invalid JSON body.',
    });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(413).json({
      error: invitePath
        ? 'Ukuran isi permintaan terlalu besar.'
        : 'Request body is too large.',
    });
  }

  logServerError(error);
  return res.status(500).json({
    error: invitePath
      ? 'Terjadi kesalahan internal.'
      : 'Internal server error.',
  });
});

module.exports = app;
