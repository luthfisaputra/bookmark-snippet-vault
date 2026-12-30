const express = require('express');
const { pool } = require('../db');

const router = express.Router();

const MAX_ID = 2147483647;
const SORT_CLAUSES = {
  newest: 'created_at DESC, id DESC',
  oldest: 'created_at ASC, id ASC',
  title: 'LOWER(title) ASC, id ASC',
  updated: 'updated_at DESC, id DESC',
};

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) {
    return null;
  }
  return id;
}

function parseBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    return { error: `${fieldName} must be a boolean.` };
  }
  return { value };
}

function parseOptionalFields(body) {
  const { favorite, archived, language, notes } = body ?? {};
  const result = {};

  if (favorite !== undefined) {
    const parsed = parseBoolean(favorite, 'Favorite');
    if ('error' in parsed) {
      return parsed;
    }
    result.favorite = parsed.value;
  }

  if (archived !== undefined) {
    const parsed = parseBoolean(archived, 'Archived');
    if ('error' in parsed) {
      return parsed;
    }
    result.archived = parsed.value;
  }

  if (language !== undefined) {
    if (language === null) {
      result.language = null;
    } else if (typeof language !== 'string') {
      return { error: 'Language must be a string or null.' };
    } else {
      const trimmed = language.trim();
      if (trimmed.length > 30) {
        return { error: 'Language must be 30 characters or fewer.' };
      }
      result.language = trimmed || null;
    }
  }

  if (notes !== undefined) {
    if (notes === null) {
      result.notes = null;
    } else if (typeof notes !== 'string') {
      return { error: 'Notes must be a string or null.' };
    } else {
      const trimmed = notes.trim();
      if (trimmed.length > 1000) {
        return { error: 'Notes must be 1000 characters or fewer.' };
      }
      result.notes = trimmed || null;
    }
  }

  return { value: result };
}

const PATCHABLE_FIELDS = ['favorite', 'archived', 'language', 'notes'];

function parsePatchInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const keys = Object.keys(body);
  if (keys.length === 0) {
    return { error: 'At least one field is required.' };
  }

  const unknownFields = keys.filter(
    (field) => !PATCHABLE_FIELDS.includes(field),
  );
  if (unknownFields.length > 0) {
    return {
      error: `Unknown field(s): ${unknownFields.join(', ')}.`,
    };
  }

  const optional = parseOptionalFields(body);
  if ('error' in optional) {
    return optional;
  }

  if (Object.keys(optional.value).length === 0) {
    return { error: 'At least one field is required.' };
  }

  return { value: optional.value };
}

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

  const optional = parseOptionalFields(body);
  if ('error' in optional) {
    return optional;
  }

  return {
    value: {
      title: title.trim(),
      type,
      content,
      tags: tagArray,
      ...optional.value,
    },
  };
}

function parseQueryBoolean(value, fieldName) {
  if (value === undefined) {
    return { value: undefined };
  }
  if (value === 'true') {
    return { value: true };
  }
  if (value === 'false') {
    return { value: false };
  }
  return { error: `${fieldName} must be "true" or "false".` };
}

function parseNonNegativeInteger(value, fieldName, minimum) {
  if (value === undefined) {
    return { value: undefined };
  }
  if (!/^\d+$/.test(value)) {
    return { error: `${fieldName} must be an integer.` };
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) {
    return { error: `${fieldName} must be an integer greater than or equal to ${minimum}.` };
  }
  return { value: parsed };
}

router.get('/', async (req, res) => {
  const {
    type,
    tag,
    search,
    favorite,
    archived,
    trashed,
    sort,
    limit,
    offset,
  } = req.query;

  if (
    [
      type,
      tag,
      search,
      favorite,
      archived,
      trashed,
      sort,
      limit,
      offset,
    ].some((value) => value !== undefined && typeof value !== 'string')
  ) {
    return res.status(400).json({
      error: 'Query parameters must be single values.',
    });
  }

  const favoriteFilter = parseQueryBoolean(favorite, 'favorite');
  if ('error' in favoriteFilter) {
    return res.status(400).json({ error: favoriteFilter.error });
  }

  const archivedFilter = parseQueryBoolean(archived, 'archived');
  if ('error' in archivedFilter) {
    return res.status(400).json({ error: archivedFilter.error });
  }

  const trashedFilter = parseQueryBoolean(trashed, 'trashed');
  if ('error' in trashedFilter) {
    return res.status(400).json({ error: trashedFilter.error });
  }

  const sortValue = sort?.trim() || 'newest';
  if (!Object.hasOwn(SORT_CLAUSES, sortValue)) {
    return res.status(400).json({
      error: 'sort must be one of: newest, oldest, title, updated.',
    });
  }

  const limitFilter = parseNonNegativeInteger(limit, 'limit', 1);
  if ('error' in limitFilter) {
    return res.status(400).json({ error: limitFilter.error });
  }

  const offsetFilter = parseNonNegativeInteger(offset, 'offset', 0);
  if ('error' in offsetFilter) {
    return res.status(400).json({ error: offsetFilter.error });
  }

  const filters = [];
  const values = [req.user.id];
  filters.push(`user_id = $${values.length}`);

  const isTrashed = trashedFilter.value === true;

  if (isTrashed) {
    filters.push('deleted_at IS NOT NULL');
  } else {
    filters.push('deleted_at IS NULL');
  }

  if (archivedFilter.value !== undefined) {
    values.push(archivedFilter.value);
    filters.push(`archived = $${values.length}`);
  } else if (!isTrashed) {
    filters.push('archived = false');
  }

  if (favoriteFilter.value !== undefined) {
    values.push(favoriteFilter.value);
    filters.push(`favorite = $${values.length}`);
  }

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
    const trimmedSearch = search.trim();
    values.push(trimmedSearch);
    const ftsParam = `$${values.length}`;
    values.push(`%${trimmedSearch}%`);
    const ilikeParam = `$${values.length}`;
    filters.push(
      `(search_vector @@ websearch_to_tsquery('simple', ${ftsParam}) OR title ILIKE ${ilikeParam} OR content ILIKE ${ilikeParam} OR EXISTS (SELECT 1 FROM unnest(tags) AS t WHERE t ILIKE ${ilikeParam}))`,
    );
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const dataValues = [...values];
  let paginationClause = '';

  if (limitFilter.value !== undefined) {
    dataValues.push(limitFilter.value);
    paginationClause += ` LIMIT $${dataValues.length}`;
  }
  if (offsetFilter.value !== undefined) {
    dataValues.push(offsetFilter.value);
    paginationClause += ` OFFSET $${dataValues.length}`;
  }

  try {
    const [countResult, result] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total FROM vault_items ${whereClause}`,
        values,
      ),
      pool.query(
        `SELECT * FROM vault_items ${whereClause} ORDER BY ${SORT_CLAUSES[sortValue]}${paginationClause}`,
        dataValues,
      ),
    ]);

    res.set('X-Total-Count', String(countResult.rows[0]?.total ?? 0));
    return res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch items:', error);
    return res.status(500).json({ error: 'Failed to fetch items.' });
  }
});

router.post('/:id/restore', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  try {
    const result = await pool.query(
      `UPDATE vault_items
       SET deleted_at = NULL
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NOT NULL
       RETURNING *`,
      [id, req.user.id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found in trash.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Failed to restore item:', error);
    return res.status(500).json({ error: 'Failed to restore item.' });
  }
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM vault_items WHERE id = $1 AND user_id = $2',
      [id, req.user.id],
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
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  const parsed = parseItemInput(req.body);
  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const { title, type, content, tags, favorite, archived, language, notes } =
    parsed.value;
  const hasLanguage = language !== undefined;
  const hasNotes = notes !== undefined;

  try {
    const result = await pool.query(
      `UPDATE vault_items
       SET title = $1,
           type = $2,
           content = $3,
           tags = $4,
           favorite = COALESCE($5::boolean, favorite),
           archived = COALESCE($6::boolean, archived),
           language = CASE WHEN $7::boolean THEN $8::varchar(30) ELSE language END,
           notes = CASE WHEN $9::boolean THEN $10::text ELSE notes END
       WHERE id = $11 AND user_id = $12
       RETURNING *`,
      [
        title,
        type,
        content,
        tags,
        favorite ?? null,
        archived ?? null,
        hasLanguage,
        language ?? null,
        hasNotes,
        notes ?? null,
        id,
        req.user.id,
      ],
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

router.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  const parsed = parsePatchInput(req.body);
  if ('error' in parsed) {
    return res.status(400).json({ error: parsed.error });
  }

  const fields = parsed.value;
  const columns = Object.keys(fields);
  const values = columns.map((column) => fields[column]);
  values.push(id);
  values.push(req.user.id);

  const assignments = columns
    .map((column, index) => `${column} = $${index + 1}`)
    .join(', ');

  try {
    const result = await pool.query(
      `UPDATE vault_items
       SET ${assignments}
       WHERE id = $${values.length - 1} AND user_id = $${values.length}
       RETURNING *`,
      values,
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Failed to patch item:', error);
    return res.status(500).json({ error: 'Failed to update item.' });
  }
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(404).json({ error: 'Item not found.' });
  }

  const permanentFilter = parseQueryBoolean(req.query.permanent, 'permanent');
  if ('error' in permanentFilter) {
    return res.status(400).json({ error: permanentFilter.error });
  }

  try {
    if (permanentFilter.value === true) {
      const result = await pool.query(
        'DELETE FROM vault_items WHERE id = $1 AND user_id = $2 RETURNING *',
        [id, req.user.id],
      );

      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Item not found.' });
      }

      return res.json(result.rows[0]);
    }

    const result = await pool.query(
      `UPDATE vault_items
       SET deleted_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       RETURNING *`,
      [id, req.user.id],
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
      `INSERT INTO vault_items (user_id, title, type, content, tags, favorite, archived, language, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        req.user.id,
        title,
        type,
        content,
        tags,
        parsed.value.favorite ?? false,
        parsed.value.archived ?? false,
        parsed.value.language ?? null,
        parsed.value.notes ?? null,
      ],
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Failed to create item:', error);
    return res.status(500).json({ error: 'Failed to create item.' });
  }
});

module.exports = router;
