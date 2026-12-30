const express = require('express');
const { pool } = require('../db');

const router = express.Router();

function normalizeTagName(rawValue) {
  if (typeof rawValue !== 'string') {
    return null;
  }
  const value = rawValue.trim();
  if (!value) {
    return null;
  }
  return value;
}

function replaceTagInList(tags, oldName, newName) {
  const oldLower = oldName.toLowerCase();
  const newLower = newName.toLowerCase();
  const result = [];

  for (const tag of tags ?? []) {
    const nextTag =
      typeof tag === 'string' && tag.toLowerCase() === oldLower ? newName : tag;
    if (typeof nextTag !== 'string') {
      continue;
    }
    if (nextTag.toLowerCase() === newLower) {
      const existingIndex = result.findIndex(
        (candidate) => candidate.toLowerCase() === newLower,
      );
      if (existingIndex !== -1) {
        result[existingIndex] = newName;
        continue;
      }
      result.push(newName);
      continue;
    }
    if (
      !result.some(
        (candidate) => candidate.toLowerCase() === nextTag.toLowerCase(),
      )
    ) {
      result.push(nextTag);
    }
  }

  return result;
}

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT MIN(t.tag) AS name, COUNT(*)::int AS count
       FROM vault_items v
       CROSS JOIN LATERAL unnest(v.tags) AS t(tag)
       WHERE v.deleted_at IS NULL
         AND v.archived = false
         AND v.user_id = $1
         AND t.tag IS NOT NULL
         AND btrim(t.tag) <> ''
       GROUP BY lower(t.tag)
       ORDER BY lower(MIN(t.tag)) ASC`,
      [req.user.id],
    );

    return res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch tags:', error);
    return res.status(500).json({ error: 'Failed to fetch tags.' });
  }
});

router.put('/:name', async (req, res) => {
  const oldName = normalizeTagName(req.params.name);
  if (!oldName) {
    return res.status(400).json({ error: 'Tag name is required.' });
  }

  const rawNewName =
    req.body?.name !== undefined ? req.body.name : req.body?.newName;
  const newName = normalizeTagName(rawNewName);
  if (!newName) {
    return res.status(400).json({ error: 'New tag name is required.' });
  }
  if (newName.includes(',')) {
    return res.status(400).json({ error: 'Tag name cannot contain commas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matches = await client.query(
      `SELECT id, tags
       FROM vault_items
       WHERE user_id = $1
         AND EXISTS (
           SELECT 1 FROM unnest(tags) AS t WHERE lower(t) = lower($2)
       )`,
      [req.user.id, oldName],
    );

    let updated = 0;
    for (const row of matches.rows) {
      const nextTags = replaceTagInList(row.tags, oldName, newName);
      await client.query(
        'UPDATE vault_items SET tags = $1 WHERE id = $2 AND user_id = $3',
        [nextTags, row.id, req.user.id],
      );
      updated += 1;
    }

    await client.query('COMMIT');
    return res.json({ from: oldName, to: newName, updated });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Failed to rename tag:', error);
    return res.status(500).json({ error: 'Failed to rename tag.' });
  } finally {
    client.release();
  }
});

router.delete('/:name', async (req, res) => {
  const tagName = normalizeTagName(req.params.name);
  if (!tagName) {
    return res.status(400).json({ error: 'Tag name is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matches = await client.query(
      `SELECT id, tags
       FROM vault_items
       WHERE user_id = $1
         AND EXISTS (
           SELECT 1 FROM unnest(tags) AS t WHERE lower(t) = lower($2)
       )`,
      [req.user.id, tagName],
    );

    let updated = 0;
    for (const row of matches.rows) {
      const nextTags = (row.tags ?? []).filter(
        (tag) =>
          typeof tag !== 'string' || tag.toLowerCase() !== tagName.toLowerCase(),
      );
      await client.query(
        'UPDATE vault_items SET tags = $1 WHERE id = $2 AND user_id = $3',
        [nextTags, row.id, req.user.id],
      );
      updated += 1;
    }

    await client.query('COMMIT');
    return res.json({ name: tagName, updated });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Failed to remove tag:', error);
    return res.status(500).json({ error: 'Failed to remove tag.' });
  } finally {
    client.release();
  }
});

module.exports = router;
