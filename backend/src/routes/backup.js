const express = require('express');
const { pool } = require('../db');

const router = express.Router();

const IMPORT_MODES = ['merge', 'replace'];
const MAX_TITLE_LENGTH = 150;

function parseValidTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function parseTags(tags) {
  if (tags === undefined || tags === null) {
    return { value: [] };
  }

  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) {
    return { error: 'Tags must be an array of strings.' };
  }

  const normalized = [];
  for (const rawTag of tags) {
    const tag = rawTag.trim();
    if (
      tag &&
      !normalized.some(
        (existing) => existing.toLowerCase() === tag.toLowerCase(),
      )
    ) {
      normalized.push(tag);
    }
  }

  return { value: normalized };
}

function parseBackupItem(rawItem, index) {
  const prefix = `Item ${index + 1}: `;

  if (
    rawItem === null ||
    typeof rawItem !== 'object' ||
    Array.isArray(rawItem)
  ) {
    return { error: `${prefix}Item must be a JSON object.` };
  }

  const { title, type, content, tags, favorite, archived, language, notes } =
    rawItem;

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    typeof type !== 'string' ||
    !type.trim() ||
    typeof content !== 'string' ||
    !content.trim()
  ) {
    return { error: `${prefix}Title, type, and content are required.` };
  }

  const trimmedTitle = title.trim();
  if (trimmedTitle.length > MAX_TITLE_LENGTH) {
    return {
      error: `${prefix}Title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    };
  }

  if (!['bookmark', 'snippet'].includes(type)) {
    return { error: `${prefix}Type must be either "bookmark" or "snippet".` };
  }

  const parsedTags = parseTags(tags);
  if ('error' in parsedTags) {
    return { error: `${prefix}${parsedTags.error}` };
  }

  if (favorite !== undefined && typeof favorite !== 'boolean') {
    return { error: `${prefix}Favorite must be a boolean.` };
  }

  if (archived !== undefined && typeof archived !== 'boolean') {
    return { error: `${prefix}Archived must be a boolean.` };
  }

  let parsedLanguage = null;
  if (language !== undefined && language !== null) {
    if (typeof language !== 'string') {
      return { error: `${prefix}Language must be a string or null.` };
    }
    parsedLanguage = language.trim() || null;
    if (parsedLanguage.length > 30) {
      return {
        error: `${prefix}Language must be 30 characters or fewer.`,
      };
    }
  }

  let parsedNotes = null;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== 'string') {
      return { error: `${prefix}Notes must be a string or null.` };
    }
    parsedNotes = notes.trim() || null;
    if (parsedNotes.length > 1000) {
      return {
        error: `${prefix}Notes must be 1000 characters or fewer.`,
      };
    }
  }

  const createdAt = parseValidTimestamp(rawItem.created_at) ?? new Date();
  const updatedAt =
    parseValidTimestamp(rawItem.updated_at) ?? new Date(createdAt);
  const deletedAt = parseValidTimestamp(rawItem.deleted_at);

  return {
    value: {
      title: trimmedTitle,
      type,
      content,
      tags: parsedTags.value,
      favorite: favorite ?? false,
      archived: archived ?? false,
      language: parsedLanguage,
      notes: parsedNotes,
      created_at: createdAt,
      updated_at: updatedAt,
      deleted_at: deletedAt,
    },
  };
}

function parseImportInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const { mode, items } = body;

  if (!IMPORT_MODES.includes(mode)) {
    return { error: 'Mode must be either "merge" or "replace".' };
  }

  if (!Array.isArray(items)) {
    return { error: 'Items must be an array.' };
  }

  const parsedItems = [];
  for (let index = 0; index < items.length; index += 1) {
    const parsed = parseBackupItem(items[index], index);
    if ('error' in parsed) {
      return parsed;
    }
    parsedItems.push(parsed.value);
  }

  return { value: { mode, items: parsedItems } };
}

router.get('/export', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM vault_items WHERE user_id = $1 ORDER BY id ASC',
      [req.user.id],
    );

    return res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      items: result.rows,
    });
  } catch (error) {
    console.error('Failed to export backup:', error);
    return res.status(500).json({ error: 'Failed to export backup.' });
  }
});

router.post('/import', async (req, res) => {
  const parsed = parseImportInput(req.body);
  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const { mode, items } = parsed.value;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (mode === 'replace') {
      await client.query('DELETE FROM vault_items WHERE user_id = $1', [
        req.user.id,
      ]);
    }

    for (const item of items) {
      await client.query(
        `INSERT INTO vault_items
           (user_id, title, type, content, tags, favorite, archived, language, notes, created_at, updated_at, deleted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          req.user.id,
          item.title,
          item.type,
          item.content,
          item.tags,
          item.favorite,
          item.archived,
          item.language,
          item.notes,
          item.created_at,
          item.updated_at,
          item.deleted_at,
        ],
      );
    }

    await client.query('COMMIT');
    return res.json({ mode, imported: items.length });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to rollback backup import:', rollbackError);
    }
    console.error('Failed to import backup:', error);
    return res.status(500).json({ error: 'Failed to import backup.' });
  } finally {
    client.release();
  }
});

module.exports = router;
