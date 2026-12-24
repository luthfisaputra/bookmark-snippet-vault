const path = require('path');
const cors = require('cors');
const dotenv = require('dotenv');
const express = require('express');
const itemsRouter = require('./routes/items');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/items', itemsRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
