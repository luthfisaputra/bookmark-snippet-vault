const path = require('path');
const cors = require('cors');
const dotenv = require('dotenv');
const express = require('express');
const itemsRouter = require('./routes/items');
const linkPreviewRouter = require('./routes/linkPreview');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/items', itemsRouter);
app.use('/api/link-preview', linkPreviewRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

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

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
