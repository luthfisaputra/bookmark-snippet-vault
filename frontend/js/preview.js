import { fetchLinkPreview } from './api.js';
import { createIcon } from './ui.js';

const PLATFORM_DEFINITIONS = [
  {
    id: 'youtube',
    label: 'YouTube',
    hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
    video: true,
  },
  { id: 'vimeo', label: 'Vimeo', hosts: ['vimeo.com'], video: true },
  {
    id: 'dailymotion',
    label: 'Dailymotion',
    hosts: ['dailymotion.com', 'dai.ly'],
    video: true,
  },
  { id: 'github', label: 'GitHub', hosts: ['github.com'] },
  { id: 'gitlab', label: 'GitLab', hosts: ['gitlab.com'] },
  { id: 'medium', label: 'Medium', hosts: ['medium.com'] },
  { id: 'stackoverflow', label: 'Stack Overflow', hosts: ['stackoverflow.com'] },
  { id: 'mdn', label: 'MDN', hosts: ['developer.mozilla.org'] },
  { id: 'figma', label: 'Figma', hosts: ['figma.com'] },
  { id: 'x', label: 'X', hosts: ['x.com', 'twitter.com'] },
  { id: 'instagram', label: 'Instagram', hosts: ['instagram.com'] },
  { id: 'tiktok', label: 'TikTok', hosts: ['tiktok.com'] },
  { id: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'fb.com'] },
  { id: 'reddit', label: 'Reddit', hosts: ['reddit.com'] },
  { id: 'linkedin', label: 'LinkedIn', hosts: ['linkedin.com'] },
  { id: 'wikipedia', label: 'Wikipedia', hosts: ['wikipedia.org'] },
  { id: 'npm', label: 'npm', hosts: ['npmjs.com'] },
  { id: 'codepen', label: 'CodePen', hosts: ['codepen.io'] },
  { id: 'dribbble', label: 'Dribbble', hosts: ['dribbble.com'] },
  { id: 'behance', label: 'Behance', hosts: ['behance.net'] },
  { id: 'notion', label: 'Notion', hosts: ['notion.so', 'notion.site'] },
];

const PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const PREVIEW_ERROR_TTL_MS = 60 * 1000;
const PREVIEW_CACHE_MAX_ENTRIES = 100;
const linkPreviewCache = new Map();

function hostMatchesDomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function getPlatformInfo(urlString) {
  let parsed;

  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const definition = PLATFORM_DEFINITIONS.find((platform) =>
    platform.hosts.some((domain) => hostMatchesDomain(rawHost, domain)),
  );

  if (definition) {
    return {
      id: definition.id,
      label: definition.label,
      host: rawHost,
      video: Boolean(definition.video),
    };
  }

  return {
    id: 'website',
    label: rawHost.replace(/^www\./, '') || rawHost,
    host: rawHost,
    video: false,
  };
}

export function extractYouTubeVideoId(urlString) {
  let parsed;

  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const isYouTubeHost = ['youtu.be', 'youtube.com', 'youtube-nocookie.com'].some(
    (domain) => hostMatchesDomain(host, domain),
  );

  if (!isYouTubeHost) return null;

  const path = parsed.pathname || '/';
  let videoId = null;

  if (hostMatchesDomain(host, 'youtu.be')) {
    videoId = /^\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(path)?.[1] ?? null;
  } else if (path === '/watch' || path === '/watch/') {
    videoId = parsed.searchParams.get('v');
  } else {
    videoId =
      /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(path)?.[1] ??
      null;
  }

  return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
}

export function detectVideoHint(urlString, platform) {
  if (!platform?.video) return null;

  let parsed;

  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  const path = parsed.pathname || '/';

  if (platform.id === 'youtube') {
    const videoId = extractYouTubeVideoId(urlString);
    return videoId
      ? {
          provider: 'youtube',
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        }
      : null;
  }

  if (platform.id === 'vimeo') {
    return /\/(\d{6,})(?:\/|$)/.test(path)
      ? { provider: 'vimeo', thumbnailUrl: null }
      : null;
  }

  if (platform.id === 'dailymotion') {
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const isShortHost = hostMatchesDomain(host, 'dai.ly');
    const matchesVideo =
      (isShortHost && /^\/[A-Za-z0-9]+(?:\/|$)/.test(path)) ||
      /^\/(?:embed\/)?video\/[A-Za-z0-9]+(?:\/|$)/.test(path) ||
      /^\/embed\/[A-Za-z0-9]+(?:\/|$)/.test(path);

    return matchesVideo
      ? { provider: 'dailymotion', thumbnailUrl: null }
      : null;
  }

  return null;
}

export function clearPreviewCacheForSession() {
  linkPreviewCache.clear();
}

export function getLinkPreview(url, { retryFailed = false } = {}) {
  const cached = linkPreviewCache.get(url);

  if (cached && cached.expiresAt > Date.now()) {
    if (!retryFailed || !cached.settled || cached.ok) {
      return cached.promise;
    }
  }

  if (cached) {
    linkPreviewCache.delete(url);
  }

  const entry = {
    promise: null,
    expiresAt: Number.POSITIVE_INFINITY,
    settled: false,
    ok: false,
  };

  entry.promise = fetchLinkPreview(url).then((result) => {
    entry.settled = true;
    entry.ok = result.ok;

    if (linkPreviewCache.get(url) === entry) {
      entry.expiresAt =
        Date.now() +
        (result.ok ? PREVIEW_CACHE_TTL_MS : PREVIEW_ERROR_TTL_MS);
    }

    return result;
  });

  linkPreviewCache.set(url, entry);

  while (linkPreviewCache.size > PREVIEW_CACHE_MAX_ENTRIES) {
    const oldestKey = linkPreviewCache.keys().next().value;
    if (oldestKey === undefined || oldestKey === url) break;
    linkPreviewCache.delete(oldestKey);
  }

  return entry.promise;
}

export function createPlatformChip(platform) {
  const chip = document.createElement('span');
  chip.className = 'item-platform';
  chip.setAttribute('data-platform', platform.id);
  chip.append(createIcon(platform.video ? 'play' : 'globe'));

  const label = document.createElement('span');
  label.className = 'item-platform-label';
  label.textContent = platform.label;
  chip.append(label);

  return chip;
}

export function createVideoPreview({ safeUrl, title, platform }) {
  const preview = document.createElement('a');
  preview.className = 'item-preview';
  preview.href = safeUrl;
  preview.target = '_blank';
  preview.rel = 'noopener noreferrer';

  const accessibleTitle = String(title ?? '').trim() || 'bookmark';
  preview.setAttribute(
    'aria-label',
    `Buka video ${accessibleTitle} di ${platform.label}`,
  );

  const fallback = document.createElement('span');
  fallback.className = 'item-preview-fallback';
  fallback.setAttribute('aria-hidden', 'true');

  const play = document.createElement('span');
  play.className = 'item-preview-play';
  play.append(createIcon('play'));

  const platformLabel = document.createElement('span');
  platformLabel.className = 'item-preview-platform';
  platformLabel.textContent = platform.label;

  const hint = document.createElement('span');
  hint.className = 'item-preview-hint';
  hint.textContent = 'Tonton video';

  fallback.append(play, platformLabel, hint);
  preview.append(fallback);

  return preview;
}

export function setPreviewThumbnail(preview, thumbnailUrl) {
  if (!thumbnailUrl) return;

  const image = document.createElement('img');
  image.className = 'item-preview-thumb';
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.setAttribute('loading', 'lazy');
  image.setAttribute('referrerpolicy', 'no-referrer');

  image.addEventListener('load', () => {
    preview.classList.add('has-thumbnail');
  });
  image.addEventListener('error', () => {
    preview.classList.remove('has-thumbnail');
    image.remove();
  });

  preview.append(image);
  image.src = thumbnailUrl;
}

export function loadCardVideoPreview({
  card,
  preview,
  urlElement,
  safeUrl,
  title,
  platform,
  videoHint,
}) {
  getLinkPreview(safeUrl).then((result) => {
    if (!card.isConnected || !result.ok) return;

    const { data } = result;
    const isVideo =
      data.kind === 'video' ||
      data.provider !== null ||
      Boolean(videoHint);

    if (!isVideo) return;

    let media = preview;

    if (!media) {
      media = createVideoPreview({ safeUrl, title, platform });
      urlElement.before(media);
    }

    if (data.thumbnailUrl) {
      setPreviewThumbnail(media, data.thumbnailUrl);
    }
  });
}
