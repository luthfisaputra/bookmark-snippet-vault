const express = require('express');
const {
  LinkPreviewError,
  fetchLinkPreview,
  normalizeLinkUrl,
} = require('../linkPreview');

const router = express.Router();

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const cache = new Map();

const PUBLIC_ERROR_MESSAGES = {
  invalid_url: 'A valid http or https URL is required.',
  blocked_url: 'URL is not allowed.',
  timeout: 'Timed out while fetching link metadata.',
};

function getCachedPreview(key) {
  const entry = cache.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  return entry.value;
}

function cachePreview(key, value) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }

  cache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function sendPreviewError(res, error) {
  if (error instanceof LinkPreviewError) {
    const message =
      PUBLIC_ERROR_MESSAGES[error.code] || 'Failed to fetch link metadata.';
    return res.status(error.status).json({ error: message });
  }

  console.error('Failed to build link preview:', error);
  return res.status(502).json({ error: 'Failed to fetch link metadata.' });
}

router.get('/', async (req, res) => {
  const { url } = req.query;

  if (typeof url !== 'string' || !url.trim()) {
    return res.status(400).json({
      error: 'A valid http or https URL is required.',
    });
  }

  let normalizedUrl;
  try {
    normalizedUrl = normalizeLinkUrl(url);
  } catch (error) {
    return sendPreviewError(res, error);
  }

  const cached = getCachedPreview(normalizedUrl);
  if (cached) {
    return res.json(cached);
  }

  try {
    const preview = await fetchLinkPreview(normalizedUrl);
    cachePreview(normalizedUrl, preview);
    return res.json(preview);
  } catch (error) {
    return sendPreviewError(res, error);
  }
});

module.exports = router;
