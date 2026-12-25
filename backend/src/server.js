const path = require('path');
const cors = require('cors');
const express = require('express');
const config = require('./config');
const itemsRouter = require('./routes/items');
const tagsRouter = require('./routes/tags');
const linkPreviewRouter = require('./routes/linkPreview');

const app = express();

if (config.corsOrigins.length > 0) {
  app.use(
    cors({
      origin: config.corsOrigins,
      exposedHeaders: ['X-Total-Count'],
    }),
  );
}

app.use(express.json());

app.use('/api/items', itemsRouter);
app.use('/api/tags', tagsRouter);
app.use('/api/link-preview', linkPreviewRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Keep unknown API routes as JSON instead of falling through to static files.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use(express.static(path.resolve(__dirname, '../../frontend')));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }

  console.error('Unexpected server error:', error);
  return res.status(500).json({ error: 'Internal server error.' });
});

app.listen(config.port, () => {
  console.log(`Server listening on port ${config.port}`);
});
