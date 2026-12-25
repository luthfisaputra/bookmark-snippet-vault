const express = require('express');
const { pool } = require('../db');

const router = express.Router();

function parseItemInput(body) {
  const { title, type, content, tags } = body ?? {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    typeof type !== 'string' ||
    !type.trim() ||
    typeof content !== 'string' ||
    !content.trim()
  ) {
    return { error: 'Title, type, and content are required.' };
  }

  if (!['bookmark', 'snippet'].includes(type)) {
    return { error: 'Type must be either "bookmark" or "snippet".' };
  }

  if (tags !== undefined && typeof tags !== 'string') {
    return { error: 'Tags must be a comma-separated string.' };
  }

  const tagArray = tags
    ? tags
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag, index, allTags) =>
          Boolean(tag) &&
          allTags.findIndex(
            (candidate) => candidate.toLowerCase() === tag.toLowerCase(),
          ) === index
        )
    : [];

  return {
    value: {
      title: title.trim(),
      type,
      content,
      tags: tagArray,
    },
  };
}

router.get('/', async (req, res) => {
  const { type, tag, search } = req.query;

  if (
    [type, tag, search].some(
      (value) => value !== undefined && typeof value !== 'string',
    )
  ) {
    return res.status(400).json({
      error: 'Type, tag, and search filters must be single values.',
    });
  }

  const filters = [];
  const values = [];

  if (type?.trim()) {
    values.push(type.trim());
    filters.push(`type = $${values.length}`);
  }

  if (tag?.trim()) {
    values.push(tag.trim());
    filters.push(
      `EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE lower(t) = lower($${values.length}))`,
    );
  }

  if (search?.trim()) {
    values.push(`%${search.trim()}%`);
    filters.push(
      `(title ILIKE $${values.length} OR content ILIKE $${values.length} OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE $${values.length}))`,
    );
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  try {
    const result = await pool.query(
      `SELECT * FROM vault_items ${whereClause} ORDER BY created_at DESC`,
      values,
    );

    return res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch items:', error);
    return res.status(500).json({ error: 'Failed to fetch items.' });
  }
});

router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM vault_items WHERE id = $1',
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Failed to fetch item:', error);
    return res.status(500).json({ error: 'Failed to fetch item.' });
  }
});

router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  const parsed = parseItemInput(req.body);

  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const { title, type, content, tags } = parsed.value;

  try {
    const result = await pool.query(
      `UPDATE vault_items
       SET title = $1, type = $2, content = $3, tags = $4
       WHERE id = $5
       RETURNING *`,
      [title, type, content, tags, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Failed to update item:', error);
    return res.status(500).json({ error: 'Failed to update item.' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  try {
    const result = await pool.query(
      'DELETE FROM vault_items WHERE id = $1 RETURNING *',
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Failed to delete item:', error);
    return res.status(500).json({ error: 'Failed to delete item.' });
  }
});

router.post('/', async (req, res) => {
  const parsed = parseItemInput(req.body);

  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const { title, type, content, tags } = parsed.value;

  try {
    const result = await pool.query(
      `INSERT INTO vault_items (title, type, content, tags)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [title, type, content, tags],
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Failed to create item:', error);
    return res.status(500).json({ error: 'Failed to create item.' });
  }
});

module.exports = router;
