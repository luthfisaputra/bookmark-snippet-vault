const API_BASE_URL = 'http://localhost:3000/api';
const API_ITEMS_URL = `${API_BASE_URL}/items`;
const API_LINK_PREVIEW_URL = `${API_BASE_URL}/link-preview`;
const THEME_STORAGE_KEY = 'vault-theme';
const THEME_LABELS = {
  system: 'Ikuti sistem',
  light: 'Terang',
  dark: 'Gelap',
};
const THEME_COLORS = {
  light: '#ffffff',
  dark: '#111a2b',
};
const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

// DOM references
const itemsStatus = document.querySelector('#items-status');
const itemsList = document.querySelector('#items-list');
const searchInput = document.querySelector('#search-input');
const searchClear = document.querySelector('#search-clear');
const typeFilterInputs = Array.from(
  document.querySelectorAll('input[name="type-filter"]'),
);
const tagFilter = document.querySelector('#tag-filter');
const tagFilterButton = document.querySelector('#tag-filter-button');
const tagFilterButtonLabel = document.querySelector(
  '#tag-filter-button-label',
);
const tagPopover = document.querySelector('#tag-popover');
const tagPopoverClose = document.querySelector('#tag-popover-close');
const tagPopoverSearchWrap = document.querySelector('#tag-popover-search-wrap');
const tagPopoverSearch = document.querySelector('#tag-popover-search');
const tagOptions = document.querySelector('#tag-options');
const tagPopoverEmpty = document.querySelector('#tag-popover-empty');
const activeFilters = document.querySelector('#active-filters');
const filterChips = document.querySelector('#filter-chips');
const resetFiltersButton = document.querySelector('#reset-filters');
const itemsHeading = document.querySelector('#items-heading');

const openAddItemButton = document.querySelector('#open-add-item');
const itemDialog = document.querySelector('#item-dialog');
const itemForm = document.querySelector('#item-form');
const itemFormHeading = document.querySelector('#item-form-heading');
const itemFormSubtitle = document.querySelector('#item-form-subtitle');
const itemSubmit = document.querySelector('#item-submit');
const itemCancel = document.querySelector('#item-cancel');
const itemDialogClose = document.querySelector('#item-dialog-close');
const formError = document.querySelector('#form-error');
const discardPrompt = document.querySelector('#discard-prompt');
const discardCancel = document.querySelector('#discard-cancel');
const discardConfirm = document.querySelector('#discard-confirm');

const deleteDialog = document.querySelector('#delete-dialog');
const deleteDialogMessage = document.querySelector('#delete-dialog-message');
const deleteError = document.querySelector('#delete-error');
const deleteCancel = document.querySelector('#delete-cancel');
const deleteConfirm = document.querySelector('#delete-confirm');
const deleteConfirmLabel = document.querySelector('#delete-confirm-label');

const themePicker = document.querySelector('#theme-picker');
const themeButton = document.querySelector('#theme-button');
const themeMenu = document.querySelector('#theme-menu');
const themeRadios = Array.from(
  document.querySelectorAll('input[name="theme-preference"]'),
);
const themeColorMeta = document.querySelector('#theme-color-meta');

const titleInput = document.querySelector('#item-title');
const titleError = document.querySelector('#item-title-error');
const titleFetchButton = document.querySelector('#item-fetch-title');
const titleFetchStatus = document.querySelector('#item-title-fetch-status');
const titleFetchError = document.querySelector('#item-title-fetch-error');
const typeInputs = Array.from(document.querySelectorAll('input[name="type"]'));
const fieldUrl = document.querySelector('#field-url');
const urlInput = document.querySelector('#item-url');
const urlError = document.querySelector('#item-url-error');
const fieldCode = document.querySelector('#field-code');
const codeInput = document.querySelector('#item-code');
const codeError = document.querySelector('#item-code-error');

const tagInputWrap = document.querySelector('#tag-input-wrap');
const tagInput = document.querySelector('#item-tags');
const tagChips = document.querySelector('#tag-chips');
const tagSuggestions = document.querySelector('#tag-suggestions');
const tagSuggestionsList = document.querySelector('#tag-suggestions-list');

const toastRegion = document.querySelector('#toast-region');

const state = {
  themePreference: 'system',
  editingItemId: null,
  initialFormSnapshot: null,
  isSaving: false,
  titleManual: false,
  autoFilledTitle: null,
  titleFetchRequestId: 0,
  titleFetchTimer: null,
  titleFetchPending: false,
  pendingDeleteItem: null,
  isDeleting: false,
  activeType: 'bookmark',
  tags: [],
  knownTags: [],
  tagCounts: [],
  tagMetaStatus: 'loading',
  filters: {
    search: '',
    type: '',
    tag: '',
  },
};

let lastFormField = titleInput;
const copyFeedbackTimers = new WeakMap();

// Theme
function isThemePreference(value) {
  return value === 'system' || value === 'light' || value === 'dark';
}

function resolveTheme(preference) {
  return preference === 'dark' ||
    (preference === 'system' && systemThemeQuery.matches)
    ? 'dark'
    : 'light';
}

function readStoredThemePreference() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : null;
  } catch {
    return null;
  }
}

function syncThemeControls() {
  const preference = state.themePreference;
  const label = THEME_LABELS[preference];

  themeRadios.forEach((radio) => {
    radio.checked = radio.value === preference;
  });
  themeButton.setAttribute('aria-label', `Tema tampilan: ${label}`);
  themeButton.title = `Tema tampilan: ${label}`;
}

function applyThemePreference(preference, { persist = true } = {}) {
  if (!isThemePreference(preference)) return;

  state.themePreference = preference;
  const resolvedTheme = resolveTheme(preference);
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.dataset.themePreference = preference;

  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', THEME_COLORS[resolvedTheme]);
  }

  syncThemeControls();

  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // The selected theme still applies for this page view.
    }
  }
}

function initTheme() {
  const rootPreference = document.documentElement.dataset.themePreference;
  const initialPreference = isThemePreference(rootPreference)
    ? rootPreference
    : (readStoredThemePreference() ?? 'system');

  applyThemePreference(initialPreference, { persist: false });
}

function openThemeMenu() {
  if (!themeMenu.hidden) return;
  themeMenu.hidden = false;
  themeButton.setAttribute('aria-expanded', 'true');
}

function closeThemeMenu({ restoreFocus = false } = {}) {
  if (themeMenu.hidden) return;
  themeMenu.hidden = true;
  themeButton.setAttribute('aria-expanded', 'false');

  if (restoreFocus) {
    themeButton.focus();
  }
}

// Small UI helpers
function createIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');

  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#icon-${name}`);
  svg.append(use);

  return svg;
}

function showToast(message, variant = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast--${variant}`;
  toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-atomic', 'true');

  const iconWrap = document.createElement('span');
  iconWrap.className = 'toast-icon';
  iconWrap.append(
    createIcon(variant === 'error' ? 'alert-circle' : 'check-circle'),
  );

  const messageElement = document.createElement('p');
  messageElement.className = 'toast-message';
  messageElement.textContent = message;

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'toast-close';
  closeButton.setAttribute('aria-label', 'Tutup notifikasi');
  closeButton.append(createIcon('x'));

  let timer = null;
  let startedAt = 0;
  let remaining = variant === 'error' ? 8000 : 3500;

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const removeToast = () => {
    clearTimer();
    toast.remove();
  };

  const startTimer = () => {
    if (timer !== null || remaining <= 0) return;
    startedAt = Date.now();
    timer = window.setTimeout(removeToast, remaining);
  };

  const pauseTimer = () => {
    if (timer === null) return;
    clearTimer();
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  };

  closeButton.addEventListener('click', removeToast);
  toast.addEventListener('mouseenter', pauseTimer);
  toast.addEventListener('mouseleave', startTimer);
  toast.addEventListener('focusin', pauseTimer);
  toast.addEventListener('focusout', (event) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !toast.contains(event.relatedTarget)
    ) {
      startTimer();
    }
  });

  toast.append(iconWrap, messageElement, closeButton);
  toastRegion.append(toast);

  while (toastRegion.children.length > 3) {
    toastRegion.firstElementChild.remove();
  }

  startTimer();
}

function setItemsStatus(message, variant = '') {
  itemsStatus.textContent = message;
  itemsStatus.className = 'items-status';

  if (variant) {
    itemsStatus.classList.add(variant);
  }
}

// Clipboard
async function copyText(text, button) {
  let copied = false;

  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    const temporaryInput = document.createElement('textarea');
    temporaryInput.value = text;
    temporaryInput.setAttribute('readonly', '');
    temporaryInput.style.position = 'fixed';
    temporaryInput.style.opacity = '0';
    document.body.append(temporaryInput);
    temporaryInput.select();

    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }

    temporaryInput.remove();
  }

  if (!copied) {
    showToast('Gagal menyalin kode. Silakan salin secara manual.', 'error');
    return;
  }

  const label = button.querySelector('.btn-label') ?? button;
  label.textContent = 'Tersalin';
  button.classList.add('copied');
  showToast('Kode berhasil disalin ke clipboard.');

  window.clearTimeout(copyFeedbackTimers.get(button));
  const timer = window.setTimeout(() => {
    label.textContent = 'Copy';
    button.classList.remove('copied');
  }, 1800);
  copyFeedbackTimers.set(button, timer);
}

// Item cards
let codeBlockCounter = 0;

function getSafeHttpUrl(value) {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

function formatItemDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    iso: date.toISOString(),
    label: new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date),
  };
}

function createSnippetContent(content) {
  const pre = document.createElement('pre');
  pre.className = 'item-code';

  const code = document.createElement('code');
  code.textContent = content;
  pre.append(code);

  const lines = content.split('\n').length;
  const shouldCollapse = lines > 12 || content.length > 1200;

  if (!shouldCollapse) return pre;

  const wrap = document.createElement('div');
  wrap.className = 'item-code-wrap is-collapsed';
  pre.id = `item-code-${++codeBlockCounter}`;
  wrap.append(pre);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'code-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', pre.id);

  const collapsedLabel =
    lines > 1 ? `Tampilkan semua (${lines} baris)` : 'Tampilkan semua';

  const toggleLabel = document.createElement('span');
  toggleLabel.textContent = collapsedLabel;
  toggle.append(createIcon('chevron-down'), toggleLabel);

  toggle.addEventListener('click', () => {
    const willExpand = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(willExpand));
    wrap.classList.toggle('is-collapsed', !willExpand);
    toggleLabel.textContent = willExpand ? 'Ringkas kode' : collapsedLabel;
  });

  wrap.append(toggle);
  return wrap;
}

function filterByTagFromCard(tag) {
  if (state.filters.tag.toLowerCase() !== tag.toLowerCase()) {
    state.filters.tag = tag;
    applyFiltersNow();
  }

  tagFilterButton.focus();
}

// Bookmark platform & link preview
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
const PREVIEW_TIMEOUT_MS = 8000;
const PREVIEW_CACHE_MAX_ENTRIES = 100;
const linkPreviewCache = new Map();

function hostMatchesDomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function getPlatformInfo(urlString) {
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

function extractYouTubeVideoId(urlString) {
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

function detectVideoHint(urlString, platform) {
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

function normalizeLinkPreview(data) {
  if (!data || typeof data !== 'object') return null;

  return {
    title: typeof data.title === 'string' ? data.title.trim() : '',
    siteName: typeof data.siteName === 'string' ? data.siteName.trim() : '',
    kind: data.kind === 'video' ? 'video' : 'website',
    provider: typeof data.provider === 'string' ? data.provider : null,
    thumbnailUrl: getSafeHttpUrl(data.thumbnailUrl),
  };
}

async function requestLinkPreview(url) {
  const controller = new AbortController();
  const timer = window.setTimeout(
    () => controller.abort(),
    PREVIEW_TIMEOUT_MS,
  );

  try {
    const response = await fetch(
      `${API_LINK_PREVIEW_URL}?url=${encodeURIComponent(url)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    );

    if (!response.ok) {
      throw new Error('Link preview request failed.');
    }

    const normalized = normalizeLinkPreview(await response.json());
    if (!normalized) {
      throw new Error('Link preview response is invalid.');
    }

    return { ok: true, data: normalized };
  } catch {
    return { ok: false, data: null };
  } finally {
    window.clearTimeout(timer);
  }
}

function getLinkPreview(url, { retryFailed = false } = {}) {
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

  entry.promise = requestLinkPreview(url).then((result) => {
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

function createPlatformChip(platform) {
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

function createVideoPreview({ safeUrl, title, platform }) {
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

function setPreviewThumbnail(preview, thumbnailUrl) {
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

function loadCardVideoPreview({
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

function createItemCard(item) {
  const card = document.createElement('article');
  card.className = 'item-card';

  const content =
    typeof item.content === 'string' ? item.content : String(item.content ?? '');
  const safeUrl = item.type === 'bookmark' ? getSafeHttpUrl(content) : null;
  const platform = safeUrl ? getPlatformInfo(safeUrl) : null;

  const meta = document.createElement('div');
  meta.className = 'item-card-meta';

  const typeBadge = document.createElement('span');
  typeBadge.className = `item-type item-type--${item.type}`;
  typeBadge.append(
    createIcon(item.type === 'snippet' ? 'code' : 'bookmark'),
    document.createTextNode(item.type === 'snippet' ? 'Snippet' : 'Bookmark'),
  );
  meta.append(typeBadge);

  if (platform) {
    meta.append(createPlatformChip(platform));
  }

  const formattedDate = formatItemDate(item.created_at);
  if (formattedDate) {
    const time = document.createElement('time');
    time.className = 'item-date';
    time.dateTime = formattedDate.iso;
    time.textContent = formattedDate.label;
    meta.append(time);
  }

  const title = document.createElement('h3');
  title.className = 'item-title';
  title.textContent = item.title;

  card.append(meta, title);

  if (item.type === 'snippet') {
    card.append(createSnippetContent(content));
  } else if (safeUrl) {
    let previewElement = null;
    const videoHint = detectVideoHint(safeUrl, platform);

    if (videoHint) {
      previewElement = createVideoPreview({
        safeUrl,
        title: item.title,
        platform,
      });

      if (videoHint.thumbnailUrl) {
        setPreviewThumbnail(previewElement, videoHint.thumbnailUrl);
      }

      card.append(previewElement);
    }

    const link = document.createElement('a');
    link.className = 'item-url';
    link.href = safeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(createIcon('external-link'));

    const linkText = document.createElement('span');
    linkText.className = 'item-url-text';
    linkText.textContent = content.trim();
    link.append(linkText);
    card.append(link);

    if (!videoHint || videoHint.provider !== 'youtube') {
      loadCardVideoPreview({
        card,
        preview: previewElement,
        urlElement: link,
        safeUrl,
        title: item.title,
        platform,
        videoHint,
      });
    }
  } else {
    const contentElement = document.createElement('p');
    contentElement.className = 'item-content';
    contentElement.textContent = content;
    card.append(contentElement);
  }

  const footer = document.createElement('div');
  footer.className = 'item-card-footer';

  if (Array.isArray(item.tags) && item.tags.length > 0) {
    const tags = document.createElement('div');
    tags.className = 'item-tags';

    item.tags.forEach((tag) => {
      const tagButton = document.createElement('button');
      tagButton.type = 'button';
      tagButton.className = 'item-tag';
      tagButton.textContent = `#${tag}`;
      tagButton.setAttribute('aria-label', `Filter berdasarkan tag #${tag}`);
      tagButton.addEventListener('click', () => {
        filterByTagFromCard(tag);
      });
      tags.append(tagButton);
    });

    footer.append(tags);
  }

  const actions = document.createElement('div');
  actions.className = 'item-actions';

  if (item.type === 'snippet') {
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'btn btn-primary btn-sm';

    const copyLabel = document.createElement('span');
    copyLabel.className = 'btn-label';
    copyLabel.textContent = 'Copy';

    copyButton.append(createIcon('copy'), copyLabel);
    copyButton.addEventListener('click', () => {
      copyText(content, copyButton);
    });
    actions.append(copyButton);
  } else if (safeUrl) {
    const openLink = document.createElement('a');
    openLink.href = safeUrl;
    openLink.className = 'btn btn-primary btn-sm';
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.append(createIcon('external-link'), 'Buka link');
    actions.append(openLink);
  }

  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.className = 'btn btn-secondary btn-sm';
  editButton.append(createIcon('edit'), 'Edit');
  editButton.addEventListener('click', () => {
    startEditingItem(item);
  });
  actions.append(editButton);

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'btn btn-ghost btn-sm delete-button';
  deleteButton.append(createIcon('trash'), 'Hapus');
  deleteButton.addEventListener('click', () => {
    openDeleteDialog(item);
  });
  actions.append(deleteButton);

  footer.append(actions);
  card.append(footer);

  return card;
}

// Filters, active chips, and URL sync
let searchTimer;
let itemsAbortController = null;
let tagMetaRequestId = 0;

function hasActiveFilters() {
  return Boolean(state.filters.search || state.filters.type || state.filters.tag);
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');

  return {
    search: (params.get('q') ?? '').trim(),
    type: type === 'bookmark' || type === 'snippet' ? type : '',
    tag: cleanTag(params.get('tag') ?? ''),
  };
}

function syncUrl() {
  const params = new URLSearchParams();
  const search = state.filters.search.trim();

  if (search) params.set('q', search);
  if (state.filters.type) params.set('type', state.filters.type);
  if (state.filters.tag) params.set('tag', state.filters.tag);

  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, '', nextUrl);
  }
}

function updateSearchClearButton() {
  searchClear.hidden = searchInput.value.length === 0;
}

function updateTagFilterButton() {
  const tag = state.filters.tag;

  tagFilterButtonLabel.textContent = tag ? `#${tag}` : 'Tag';
  tagFilterButton.classList.toggle('is-active', Boolean(tag));
  tagFilterButton.setAttribute(
    'aria-label',
    tag ? `Filter tag: #${tag}` : 'Filter tag',
  );
}

function createFilterChip(label, removeLabel, onRemove) {
  const chip = document.createElement('span');
  chip.className = 'filter-chip';

  const labelElement = document.createElement('span');
  labelElement.className = 'filter-chip-label';
  labelElement.textContent = label;

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'filter-chip-remove';
  removeButton.setAttribute('aria-label', removeLabel);
  removeButton.append(createIcon('x'));
  removeButton.addEventListener('click', onRemove);

  chip.append(labelElement, removeButton);
  return chip;
}

function renderActiveFilterChips() {
  filterChips.replaceChildren();

  const { search, type, tag } = state.filters;

  if (search) {
    filterChips.append(
      createFilterChip(`Cari: "${search}"`, 'Hapus filter pencarian', () => {
        searchInput.value = '';
        state.filters.search = '';
        applyFiltersNow();
        searchInput.focus();
      }),
    );
  }

  if (type) {
    const label = type === 'bookmark' ? 'Bookmark' : 'Snippet';
    filterChips.append(
      createFilterChip(`Tipe: ${label}`, 'Hapus filter tipe', () => {
        state.filters.type = '';
        syncTypeFilterControls();
        applyFiltersNow();
        typeFilterInputs.find((input) => input.checked)?.focus();
      }),
    );
  }

  if (tag) {
    filterChips.append(
      createFilterChip(`Tag: #${tag}`, 'Hapus filter tag', () => {
        state.filters.tag = '';
        applyFiltersNow();
        tagFilterButton.focus();
      }),
    );
  }

  activeFilters.hidden = !hasActiveFilters();
}

function syncTypeFilterControls() {
  typeFilterInputs.forEach((input) => {
    input.checked = input.value === state.filters.type;
  });
}

function updateFilterUi() {
  updateSearchClearButton();
  updateTagFilterButton();
  renderActiveFilterChips();
}

function syncFilterControls() {
  searchInput.value = state.filters.search;
  syncTypeFilterControls();
  updateFilterUi();
}

function applyFiltersNow() {
  window.clearTimeout(searchTimer);
  updateFilterUi();
  syncUrl();
  fetchItems();
}

function applyFiltersFromUrl() {
  window.clearTimeout(searchTimer);
  state.filters = readFiltersFromUrl();
  closeTagPopover();
  syncFilterControls();
  syncUrl();
  fetchItems();
}

// Tag filter popover
function getTagOptions() {
  const options = state.tagCounts.map(({ tag, count }) => ({ tag, count }));

  if (
    state.filters.tag &&
    !options.some(
      (option) => option.tag.toLowerCase() === state.filters.tag.toLowerCase(),
    )
  ) {
    options.push({ tag: state.filters.tag, count: 0 });
  }

  return options;
}

function createTagOptionButton(label, count, pressed, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tag-option';
  button.setAttribute('aria-pressed', String(pressed));

  if (count !== null) {
    button.setAttribute('aria-label', `${label}, ${count} item`);
  }

  const labelElement = document.createElement('span');
  labelElement.className = 'tag-option-label';
  labelElement.textContent = label;
  button.append(labelElement);

  if (count !== null) {
    const countElement = document.createElement('span');
    countElement.className = 'tag-option-count';
    countElement.textContent = String(count);
    button.append(countElement);
  }

  button.addEventListener('click', onClick);
  return button;
}

function renderTagOptions() {
  const query = tagPopoverSearch.value.trim().toLowerCase();
  const options = getTagOptions();
  const hasTags = options.length > 0;

  tagPopoverSearchWrap.hidden = !hasTags;
  tagOptions.replaceChildren();
  tagPopoverEmpty.hidden = true;

  if (!hasTags) {
    tagPopoverEmpty.textContent =
      state.tagMetaStatus === 'error'
        ? 'Daftar tag belum bisa dimuat.'
        : state.tagMetaStatus === 'loading'
          ? 'Memuat tag…'
          : 'Belum ada tag tersimpan.';
    tagPopoverEmpty.hidden = false;
    return;
  }

  if (!query) {
    tagOptions.append(
      createTagOptionButton('Semua tag', null, !state.filters.tag, () => {
        selectTagFilter('');
      }),
    );
  }

  const filteredOptions = query
    ? options.filter((option) => option.tag.toLowerCase().includes(query))
    : options;

  if (filteredOptions.length === 0) {
    tagPopoverEmpty.textContent = 'Tidak ada tag yang cocok.';
    tagPopoverEmpty.hidden = false;
    return;
  }

  filteredOptions.forEach(({ tag, count }) => {
    const isActive = state.filters.tag.toLowerCase() === tag.toLowerCase();
    tagOptions.append(
      createTagOptionButton(`#${tag}`, count, isActive, () => {
        selectTagFilter(tag);
      }),
    );
  });
}

function openTagPopover() {
  tagPopoverSearch.value = '';
  renderTagOptions();
  tagPopover.hidden = false;
  tagFilterButton.setAttribute('aria-expanded', 'true');

  if (state.tagMetaStatus === 'error') {
    refreshTagMeta();
  }

  if (!tagPopoverSearchWrap.hidden) {
    tagPopoverSearch.focus();
  } else {
    tagPopoverClose.focus();
  }
}

function closeTagPopover({ restoreFocus = false } = {}) {
  if (tagPopover.hidden) return;

  tagPopover.hidden = true;
  tagFilterButton.setAttribute('aria-expanded', 'false');
  tagPopoverSearch.value = '';

  if (restoreFocus) {
    tagFilterButton.focus();
  }
}

function selectTagFilter(tag) {
  state.filters.tag = tag;
  closeTagPopover({ restoreFocus: true });
  applyFiltersNow();
}

// Item list states
function createStateBlock({
  icon,
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  variant = '',
}) {
  const stateElement = document.createElement('div');
  stateElement.className = `items-state${variant ? ` items-state--${variant}` : ''}`;

  const iconWrap = document.createElement('span');
  iconWrap.className = 'items-state-icon';
  iconWrap.append(createIcon(icon));

  const heading = document.createElement('h3');
  heading.className = 'items-state-title';
  heading.textContent = title;

  const text = document.createElement('p');
  text.className = 'items-state-text';
  text.textContent = description;

  stateElement.append(iconWrap, heading, text);

  if (actionLabel && onAction) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className =
      variant === 'error' ? 'btn btn-secondary' : 'btn btn-primary';
    if (actionIcon) {
      button.append(createIcon(actionIcon));
    }
    button.append(actionLabel);
    button.addEventListener('click', onAction);
    stateElement.append(button);
  }

  return stateElement;
}

function resetFilters() {
  state.filters = { search: '', type: '', tag: '' };
  syncFilterControls();
  applyFiltersNow();
}

function renderEmptyState() {
  if (hasActiveFilters()) {
    setItemsStatus('Tidak ada item yang cocok dengan filter.', 'empty');
    itemsList.append(
      createStateBlock({
        icon: 'search',
        title: 'Tidak ada yang cocok',
        description:
          'Coba ubah kata kunci atau hapus beberapa filter yang sedang aktif.',
        actionLabel: 'Reset filter',
        actionIcon: 'refresh',
        onAction: () => {
          resetFilters();
          searchInput.focus();
        },
      }),
    );
    return;
  }

  setItemsStatus('Belum ada item.', 'empty');
  itemsList.append(
    createStateBlock({
      icon: 'bookmark',
      title: 'Vault masih kosong',
      description:
        'Simpan bookmark atau snippet pertama agar referensimu mudah ditemukan lagi.',
      actionLabel: 'Tambah item pertama',
      actionIcon: 'plus',
      onAction: openAddDialog,
    }),
  );
}

function renderErrorState(message) {
  itemsList.replaceChildren();
  setItemsStatus('Gagal memuat item.', 'error');
  itemsList.append(
    createStateBlock({
      variant: 'error',
      icon: 'alert-circle',
      title: 'Gagal memuat item',
      description: message,
      actionLabel: 'Coba lagi',
      actionIcon: 'refresh',
      onAction: () => fetchItems(),
    }),
  );
}

function renderLoadingState() {
  itemsList.replaceChildren();

  const fragment = document.createDocumentFragment();

  for (let index = 0; index < 3; index += 1) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.setAttribute('aria-hidden', 'true');

    const badge = document.createElement('span');
    badge.className = 'skeleton-line skeleton-badge';
    const titleLine = document.createElement('span');
    titleLine.className = 'skeleton-line skeleton-title';
    const block = document.createElement('span');
    block.className = 'skeleton-block';

    const row = document.createElement('div');
    row.className = 'skeleton-row';

    for (let pillIndex = 0; pillIndex < 2; pillIndex += 1) {
      const pill = document.createElement('span');
      pill.className = 'skeleton-pill';
      row.append(pill);
    }

    const actionPill = document.createElement('span');
    actionPill.className = 'skeleton-pill skeleton-action';
    row.append(actionPill);

    card.append(badge, titleLine, block, row);
    fragment.append(card);
  }

  itemsList.append(fragment);
}

// Item list & states
function focusItemsHeading() {
  itemsHeading.focus();
}

function renderItems(items) {
  itemsList.replaceChildren();

  if (items.length === 0) {
    renderEmptyState();
    return;
  }

  setItemsStatus(`${items.length} item`);

  items.forEach((item) => {
    itemsList.append(createItemCard(item));
  });
}

async function fetchItems() {
  if (itemsAbortController) {
    itemsAbortController.abort();
  }

  const controller = new AbortController();
  itemsAbortController = controller;

  setItemsStatus('Memuat item…');
  renderLoadingState();
  itemsList.setAttribute('aria-busy', 'true');

  const params = new URLSearchParams();
  const search = state.filters.search.trim();

  if (search) params.set('search', search);
  if (state.filters.type) params.set('type', state.filters.type);
  if (state.filters.tag) params.set('tag', state.filters.tag);

  const url = params.size
    ? `${API_ITEMS_URL}?${params.toString()}`
    : API_ITEMS_URL;

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (!response.ok) {
      throw new Error(
        'Gagal memuat item. Pastikan backend berjalan lalu coba lagi.',
      );
    }

    const items = await response.json();

    if (controller !== itemsAbortController) return;

    renderItems(items);
  } catch (error) {
    if (error?.name === 'AbortError' || controller !== itemsAbortController) {
      return;
    }

    if (error instanceof TypeError) {
      renderErrorState(
        'Tidak dapat terhubung ke server. Pastikan backend berjalan di http://localhost:3000, lalu coba lagi.',
      );
      return;
    }

    renderErrorState(
      error instanceof Error ? error.message : 'Gagal memuat item.',
    );
  } finally {
    if (controller === itemsAbortController) {
      itemsList.removeAttribute('aria-busy');
      itemsAbortController = null;
    }
  }
}

// Form validation
function showFieldError(input, errorElement, message) {
  input.setAttribute('aria-invalid', 'true');
  errorElement.textContent = message;
  errorElement.hidden = false;
}

function clearFieldError(input, errorElement) {
  input.removeAttribute('aria-invalid');
  errorElement.textContent = '';
  errorElement.hidden = true;
}

function clearFormError() {
  formError.textContent = '';
  formError.hidden = true;
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
  formError.scrollIntoView({ block: 'nearest' });
}

function clearAllValidation() {
  clearFieldError(titleInput, titleError);
  clearFieldError(urlInput, urlError);
  clearFieldError(codeInput, codeError);
  clearFormError();
}

function getSelectedType() {
  return typeInputs.find((input) => input.checked)?.value ?? 'bookmark';
}

function syncTypeFields() {
  const type = getSelectedType();
  const isSnippet = type === 'snippet';

  fieldUrl.hidden = isSnippet;
  fieldCode.hidden = !isSnippet;
  urlInput.disabled = isSnippet;
  codeInput.disabled = !isSnippet;
  state.activeType = type;
}

function handleTypeChange() {
  const nextType = getSelectedType();

  if (nextType !== state.activeType) {
    const previousInput = state.activeType === 'snippet' ? codeInput : urlInput;
    const nextInput = nextType === 'snippet' ? codeInput : urlInput;

    if (previousInput.value.trim() && !nextInput.value.trim()) {
      nextInput.value = previousInput.value;
    }

    clearFieldError(urlInput, urlError);
    clearFieldError(codeInput, codeError);
    clearFormError();
  }

  syncTypeFields();
  handleBookmarkAutofillInput();
}

function validateForm() {
  clearAllValidation();
  let firstInvalid = null;

  const title = titleInput.value.trim();

  if (!title) {
    showFieldError(titleInput, titleError, 'Judul wajib diisi.');
    firstInvalid ??= titleInput;
  } else if (title.length > 150) {
    showFieldError(titleInput, titleError, 'Judul maksimal 150 karakter.');
    firstInvalid ??= titleInput;
  }

  const type = getSelectedType();
  let content = '';

  if (type === 'bookmark') {
    const value = urlInput.value.trim();

    if (!value) {
      showFieldError(urlInput, urlError, 'URL wajib diisi.');
      firstInvalid ??= urlInput;
    } else {
      let parsedUrl = null;

      try {
        parsedUrl = new URL(value);
      } catch {
        parsedUrl = null;
      }

      if (!parsedUrl || !['http:', 'https:'].includes(parsedUrl.protocol)) {
        showFieldError(
          urlInput,
          urlError,
          'Masukkan URL yang valid dan diawali http:// atau https://.',
        );
        firstInvalid ??= urlInput;
      } else {
        content = value;
      }
    }
  } else {
    const value = codeInput.value;

    if (!value.trim()) {
      showFieldError(codeInput, codeError, 'Kode wajib diisi.');
      firstInvalid ??= codeInput;
    } else {
      content = value;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return null;
  }

  return {
    title,
    type,
    content,
    tags: state.tags.join(', '),
  };
}

// Tags
function cleanTag(rawTag) {
  return rawTag.trim().replace(/^#+/, '').trim();
}

function addTagsFromText(rawText) {
  const newTags = rawText.split(',').map(cleanTag).filter(Boolean);
  let changed = false;

  newTags.forEach((tag) => {
    const exists = state.tags.some(
      (existing) => existing.toLowerCase() === tag.toLowerCase(),
    );

    if (!exists) {
      state.tags.push(tag);
      changed = true;
    }
  });

  if (changed) {
    renderTagChips();
  }

  renderTagSuggestions();
}

function commitTagInput() {
  if (!tagInput.value.trim()) return;

  addTagsFromText(tagInput.value);
  tagInput.value = '';
  renderTagSuggestions();
}

function renderTagChips() {
  tagChips.replaceChildren();

  state.tags.forEach((tag, index) => {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';

    const label = document.createElement('span');
    label.textContent = `#${tag}`;

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'tag-chip-remove';
    removeButton.setAttribute('aria-label', `Hapus tag ${tag}`);
    removeButton.append(createIcon('x'));
    removeButton.addEventListener('click', () => {
      state.tags.splice(index, 1);
      renderTagChips();
      renderTagSuggestions();
      tagInput.focus();
    });

    chip.append(label, removeButton);
    tagChips.append(chip);
  });
}

function renderTagSuggestions() {
  const query = cleanTag(tagInput.value).toLowerCase();
  const activeTags = new Set(state.tags.map((tag) => tag.toLowerCase()));
  const suggestions = state.knownTags.filter(
    (tag) =>
      !activeTags.has(tag.toLowerCase()) &&
      (!query || tag.toLowerCase().includes(query)),
  );

  tagSuggestionsList.replaceChildren();

  if (suggestions.length === 0) {
    tagSuggestions.hidden = true;
    return;
  }

  suggestions.forEach((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tag-suggestion';
    button.textContent = `#${tag}`;

    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      addTagsFromText(tag);
      tagInput.value = '';
      renderTagSuggestions();
      tagInput.focus();
    });

    tagSuggestionsList.append(button);
  });

  tagSuggestions.hidden = false;
}

async function refreshTagMeta() {
  const requestId = ++tagMetaRequestId;

  try {
    const response = await fetch(API_ITEMS_URL);
    if (!response.ok) {
      throw new Error('Failed to fetch tags');
    }

    const items = await response.json();
    if (requestId !== tagMetaRequestId) return;

    const tagMap = new Map();

    if (Array.isArray(items)) {
      items.forEach((item) => {
        if (!Array.isArray(item.tags)) return;

        const seenInItem = new Set();

        item.tags.forEach((tag) => {
          if (typeof tag !== 'string') return;

          const cleaned = tag.trim();
          if (!cleaned) return;

          const key = cleaned.toLowerCase();
          if (seenInItem.has(key)) return;
          seenInItem.add(key);

          const existing = tagMap.get(key);

          if (existing) {
            existing.count += 1;
          } else {
            tagMap.set(key, { tag: cleaned, count: 1 });
          }
        });
      });
    }

    state.tagCounts = Array.from(tagMap.values()).sort((a, b) =>
      a.tag.localeCompare(b.tag, 'id', { sensitivity: 'base' }),
    );
    state.knownTags = state.tagCounts.map((entry) => entry.tag);
    state.tagMetaStatus = 'ready';

    renderTagSuggestions();

    if (!tagPopover.hidden) {
      renderTagOptions();
    }
  } catch {
    if (requestId !== tagMetaRequestId) return;

    state.tagMetaStatus = 'error';

    if (!tagPopover.hidden) {
      renderTagOptions();
    }
    // Saran tag bersifat opsional dan tidak boleh mengganggu alur utama.
  }
}

// Judul otomatis dari link
function getValidBookmarkUrl(rawValue) {
  const value = String(rawValue ?? '').trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return value;
  } catch {
    return null;
  }
}

function clearTitleFetchFeedback() {
  titleFetchStatus.hidden = true;
  titleFetchStatus.textContent = '';
  titleFetchError.hidden = true;
  titleFetchError.textContent = '';
}

function showTitleFetchLoading() {
  titleFetchError.hidden = true;
  titleFetchError.textContent = '';
  titleFetchStatus.textContent = 'Mengambil judul…';
  titleFetchStatus.hidden = false;
}

function showTitleFetchError(message) {
  titleFetchStatus.hidden = true;
  titleFetchStatus.textContent = '';
  titleFetchError.textContent = message;
  titleFetchError.hidden = false;
}

function updateTitleFetchButton() {
  const isEdit = state.editingItemId !== null;
  const isBookmark = getSelectedType() === 'bookmark';
  const visible = isEdit && isBookmark;

  titleFetchButton.hidden = !visible;
  titleFetchButton.disabled = visible && state.titleFetchPending;

  if (state.titleFetchPending) {
    titleFetchButton.setAttribute('aria-busy', 'true');
  } else {
    titleFetchButton.removeAttribute('aria-busy');
  }
}

function invalidateTitleFetch() {
  state.titleFetchRequestId += 1;

  if (state.titleFetchTimer !== null) {
    window.clearTimeout(state.titleFetchTimer);
    state.titleFetchTimer = null;
  }

  state.titleFetchPending = false;
  clearTitleFetchFeedback();
  updateTitleFetchButton();
}

function canAutoFillTitle() {
  if (state.titleManual) return false;

  const currentTitle = titleInput.value;
  if (!currentTitle.trim()) return true;

  return state.autoFilledTitle !== null && currentTitle === state.autoFilledTitle;
}

async function fetchTitleFromLink({ explicit = false } = {}) {
  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;

  const url = getValidBookmarkUrl(urlInput.value);

  if (!url) {
    if (explicit) {
      showTitleFetchError(
        'Isi URL yang valid terlebih dahulu untuk mengambil judul.',
      );
    }
    return;
  }

  if (!explicit && state.editingItemId !== null) return;

  const requestId = ++state.titleFetchRequestId;
  state.titleFetchPending = true;
  updateTitleFetchButton();
  showTitleFetchLoading();

  const result = await getLinkPreview(url, { retryFailed: explicit });

  if (requestId !== state.titleFetchRequestId) return;
  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;
  if (getValidBookmarkUrl(urlInput.value) !== url) return;

  state.titleFetchPending = false;
  updateTitleFetchButton();

  if (!result.ok) {
    showTitleFetchError(
      'Judul tidak dapat diambil otomatis. Isi judul secara manual.',
    );
    return;
  }

  const fetchedTitle = String(result.data.title ?? '')
    .trim()
    .slice(0, 150);

  if (!fetchedTitle) {
    showTitleFetchError('Judul tidak ditemukan. Isi judul secara manual.');
    return;
  }

  if (!explicit && !canAutoFillTitle()) {
    clearTitleFetchFeedback();
    return;
  }

  titleInput.value = fetchedTitle;
  state.autoFilledTitle = explicit ? null : fetchedTitle;
  state.titleManual = explicit;
  clearFieldError(titleInput, titleError);
  clearTitleFetchFeedback();
  clearFormError();
}

function handleBookmarkAutofillInput() {
  invalidateTitleFetch();

  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;
  if (state.editingItemId !== null) return;

  const url = getValidBookmarkUrl(urlInput.value);
  if (!url) return;

  state.titleFetchTimer = window.setTimeout(() => {
    state.titleFetchTimer = null;
    fetchTitleFromLink({ explicit: false });
  }, 350);
}

// Add / edit dialog
function setFormMode(isEdit) {
  itemFormHeading.textContent = isEdit ? 'Edit item' : 'Tambah item';
  itemFormSubtitle.textContent = isEdit
    ? 'Perbarui detail item yang sudah tersimpan.'
    : 'Simpan bookmark atau potongan kode ke vault.';
  itemSubmit.textContent = isEdit ? 'Simpan perubahan' : 'Tambahkan item';
  updateTitleFetchButton();
}

function getFormSnapshot() {
  const type = getSelectedType();
  const content = type === 'snippet' ? codeInput.value : urlInput.value;

  return JSON.stringify({
    title: titleInput.value,
    type,
    content,
    tags: state.tags,
    pendingTag: tagInput.value.trim(),
  });
}

function isFormDirty() {
  return (
    state.initialFormSnapshot !== null &&
    getFormSnapshot() !== state.initialFormSnapshot
  );
}

function hideDiscardPrompt({ restoreFocus = false } = {}) {
  if (discardPrompt.hidden) return;

  discardPrompt.hidden = true;

  if (restoreFocus) {
    const target =
      lastFormField instanceof HTMLElement &&
      itemDialog.contains(lastFormField) &&
      !lastFormField.disabled
        ? lastFormField
        : titleInput;
    target.focus();
  }
}

function showDiscardPrompt() {
  if (!discardPrompt.hidden) return;

  discardPrompt.hidden = false;
  discardCancel.focus();
}

function resetFormState() {
  state.editingItemId = null;
  state.initialFormSnapshot = null;
  state.tags = [];
  state.activeType = 'bookmark';
  state.titleManual = false;
  state.autoFilledTitle = null;
  lastFormField = titleInput;

  invalidateTitleFetch();
  hideDiscardPrompt();

  itemForm.reset();
  urlInput.value = '';
  codeInput.value = '';
  tagInput.value = '';

  clearAllValidation();
  setFormMode(false);
  syncTypeFields();
  updateTitleFetchButton();
  renderTagChips();
  renderTagSuggestions();
}

function openAddDialog() {
  if (itemDialog.open) return;

  resetFormState();
  state.initialFormSnapshot = getFormSnapshot();
  itemDialog.showModal();
  titleInput.focus();
}

function startEditingItem(item) {
  if (itemDialog.open) return;

  state.editingItemId = item.id;
  state.titleManual = false;
  state.autoFilledTitle = null;
  state.tags = Array.isArray(item.tags)
    ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim())
    : [];
  state.activeType = item.type === 'snippet' ? 'snippet' : 'bookmark';

  invalidateTitleFetch();
  itemForm.reset();
  clearAllValidation();
  hideDiscardPrompt();
  setFormMode(true);

  titleInput.value = item.title ?? '';
  typeInputs.forEach((input) => {
    input.checked = input.value === state.activeType;
  });

  if (state.activeType === 'snippet') {
    codeInput.value = item.content ?? '';
    urlInput.value = '';
  } else {
    urlInput.value = item.content ?? '';
    codeInput.value = '';
  }

  tagInput.value = '';
  syncTypeFields();
  updateTitleFetchButton();
  renderTagChips();
  renderTagSuggestions();

  state.initialFormSnapshot = getFormSnapshot();
  lastFormField = titleInput;
  itemDialog.showModal();
  titleInput.focus();
}

function closeItemDialog() {
  if (itemDialog.open) {
    itemDialog.close();
  }
}

function requestCloseItemDialog() {
  if (state.isSaving) return;

  if (isFormDirty()) {
    showDiscardPrompt();
    return;
  }

  closeItemDialog();
}

async function saveItem(event) {
  event.preventDefault();

  if (state.isSaving) return;

  hideDiscardPrompt();
  commitTagInput();
  const item = validateForm();

  if (!item) return;

  const isEdit = state.editingItemId !== null;
  const requestUrl = isEdit
    ? `${API_ITEMS_URL}/${state.editingItemId}`
    : API_ITEMS_URL;

  state.isSaving = true;
  itemSubmit.disabled = true;
  itemCancel.disabled = true;
  itemDialogClose.disabled = true;
  itemSubmit.textContent = 'Menyimpan…';
  clearFormError();

  try {
    const response = await fetch(requestUrl, {
      method: isEdit ? 'PUT' : 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(item),
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('Item tidak ditemukan. Mungkin item sudah dihapus.');
      }

      throw new Error(
        'Gagal menyimpan item. Pastikan backend berjalan lalu coba lagi.',
      );
    }

    itemDialog.close();
    resetFormState();
    showToast(
      isEdit ? 'Item berhasil diperbarui.' : 'Item berhasil ditambahkan.',
    );
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (error instanceof TypeError) {
      showFormError(
        'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.',
      );
    } else {
      showFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan item.',
      );
    }
  } finally {
    state.isSaving = false;
    itemSubmit.disabled = false;
    itemCancel.disabled = false;
    itemDialogClose.disabled = false;
    itemSubmit.textContent =
      state.editingItemId !== null ? 'Simpan perubahan' : 'Tambahkan item';
  }
}

function setDeleteDialogBusy(isBusy) {
  deleteConfirm.disabled = isBusy;
  deleteCancel.disabled = isBusy;
  deleteConfirmLabel.textContent = isBusy ? 'Menghapus…' : 'Hapus item';

  if (isBusy) {
    deleteDialog.setAttribute('aria-busy', 'true');
  } else {
    deleteDialog.removeAttribute('aria-busy');
  }
}

function openDeleteDialog(item) {
  if (deleteDialog.open) return;

  state.pendingDeleteItem = item;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteDialogMessage.textContent = `Item "${item.title}" akan dihapus dari vault.`;
  deleteDialog.showModal();
  deleteCancel.focus();
}

function closeDeleteDialog() {
  if (!deleteDialog.open || state.isDeleting) return;
  deleteDialog.close();
}

async function confirmDeleteItem() {
  const item = state.pendingDeleteItem;
  if (!item || state.isDeleting) return;

  state.isDeleting = true;
  setDeleteDialogBusy(true);
  deleteError.textContent = '';
  deleteError.hidden = true;

  let showInlineError = false;

  try {
    const response = await fetch(`${API_ITEMS_URL}/${item.id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      if (response.status === 404) {
        const notFoundError = new Error(
          'Item tidak ditemukan. Mungkin item sudah dihapus.',
        );
        notFoundError.status = 404;
        throw notFoundError;
      }

      throw new Error(
        'Gagal menghapus item. Pastikan backend berjalan lalu coba lagi.',
      );
    }

    state.pendingDeleteItem = null;
    deleteDialog.close();
    showToast('Item berhasil dihapus.');
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (error?.status === 404) {
      state.pendingDeleteItem = null;
      deleteDialog.close();
      showToast(error.message, 'error');
      fetchItems();
      refreshTagMeta();
      focusItemsHeading();
    } else {
      showInlineError = true;
      deleteError.textContent =
        error instanceof TypeError
          ? 'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.'
          : error instanceof Error
            ? error.message
            : 'Gagal menghapus item.';
      deleteError.hidden = false;
    }
  } finally {
    state.isDeleting = false;
    setDeleteDialogBusy(false);

    if (showInlineError && deleteDialog.open) {
      deleteCancel.focus();
    }
  }
}

function getFocusableElements(dialog) {
  return Array.from(
    dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(
    (element) =>
      !element.hidden &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.getClientRects().length > 0,
  );
}

function trapDialogFocus(dialog, event) {
  if (event.key !== 'Tab') return;

  const focusable = getFocusableElements(dialog);
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey) {
    if (active === first || !dialog.contains(active)) {
      event.preventDefault();
      last.focus();
    }
    return;
  }

  if (active === last || !dialog.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

function addBackdropClose(dialog, onDismiss) {
  let pointerDownOnBackdrop = false;

  dialog.addEventListener('pointerdown', (event) => {
    pointerDownOnBackdrop = event.target === dialog;
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && pointerDownOnBackdrop) {
      onDismiss();
    }
    pointerDownOnBackdrop = false;
  });
}

// Event listeners
themeButton.addEventListener('click', () => {
  if (themeMenu.hidden) {
    openThemeMenu();
  } else {
    closeThemeMenu();
  }
});

themeRadios.forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;

    applyThemePreference(radio.value);
    closeThemeMenu({ restoreFocus: true });
  });
});

themePicker.addEventListener('focusout', (event) => {
  if (
    !themeMenu.hidden &&
    event.relatedTarget instanceof Element &&
    !themePicker.contains(event.relatedTarget)
  ) {
    closeThemeMenu();
  }
});

document.addEventListener('click', (event) => {
  if (
    !themeMenu.hidden &&
    event.target instanceof Node &&
    !themePicker.contains(event.target)
  ) {
    closeThemeMenu();
  }
});

systemThemeQuery.addEventListener('change', () => {
  if (state.themePreference === 'system') {
    applyThemePreference('system', { persist: false });
  }
});

window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;

  const nextPreference = isThemePreference(event.newValue)
    ? event.newValue
    : 'system';
  applyThemePreference(nextPreference, { persist: false });
});

openAddItemButton.addEventListener('click', openAddDialog);
itemDialogClose.addEventListener('click', requestCloseItemDialog);
itemCancel.addEventListener('click', requestCloseItemDialog);
discardCancel.addEventListener('click', () => {
  hideDiscardPrompt({ restoreFocus: true });
});
discardConfirm.addEventListener('click', () => {
  if (state.isSaving) return;
  hideDiscardPrompt();
  closeItemDialog();
});

deleteCancel.addEventListener('click', closeDeleteDialog);
deleteConfirm.addEventListener('click', confirmDeleteItem);

addBackdropClose(itemDialog, requestCloseItemDialog);
addBackdropClose(deleteDialog, closeDeleteDialog);

itemDialog.addEventListener('keydown', (event) => {
  trapDialogFocus(itemDialog, event);
});
deleteDialog.addEventListener('keydown', (event) => {
  trapDialogFocus(deleteDialog, event);
});

itemForm.addEventListener('submit', saveItem);
typeInputs.forEach((input) => {
  input.addEventListener('change', handleTypeChange);
});

itemForm.addEventListener('focusin', (event) => {
  if (
    event.target instanceof HTMLElement &&
    event.target.matches('input:not([type="radio"]), textarea')
  ) {
    lastFormField = event.target;
  }
});

titleInput.addEventListener('input', () => {
  state.titleManual = true;
  state.autoFilledTitle = null;
  if (state.titleFetchPending || state.titleFetchTimer !== null) {
    invalidateTitleFetch();
  }
  clearFieldError(titleInput, titleError);
});
urlInput.addEventListener('input', () => {
  clearFieldError(urlInput, urlError);
  handleBookmarkAutofillInput();
});
titleFetchButton.addEventListener('click', () => {
  if (state.titleFetchPending) return;
  fetchTitleFromLink({ explicit: true });
});
codeInput.addEventListener('input', () => {
  clearFieldError(codeInput, codeError);
});
itemForm.addEventListener('input', () => {
  clearFormError();
  hideDiscardPrompt();
});

itemForm.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    itemForm.requestSubmit();
  }
});

itemDialog.addEventListener('cancel', (event) => {
  if (state.isSaving) {
    event.preventDefault();
    return;
  }

  if (!discardPrompt.hidden) {
    event.preventDefault();
    hideDiscardPrompt({ restoreFocus: true });
    return;
  }

  if (isFormDirty()) {
    event.preventDefault();
    showDiscardPrompt();
  }
});

itemDialog.addEventListener('close', () => {
  if (!itemDialog.open) {
    resetFormState();
  }
});

deleteDialog.addEventListener('cancel', (event) => {
  if (state.isDeleting) {
    event.preventDefault();
  }
});

deleteDialog.addEventListener('close', () => {
  state.pendingDeleteItem = null;
  state.isDeleting = false;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteConfirm.disabled = false;
  deleteCancel.disabled = false;
  deleteConfirmLabel.textContent = 'Hapus item';
  deleteDialog.removeAttribute('aria-busy');
});

tagInputWrap.addEventListener('click', (event) => {
  if (event.target.closest('button')) return;
  tagInput.focus();
});

tagInput.addEventListener('keydown', (event) => {
  if (event.isComposing) return;

  if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    commitTagInput();
    return;
  }

  if (
    event.key === 'Backspace' &&
    tagInput.value === '' &&
    state.tags.length > 0
  ) {
    event.preventDefault();
    state.tags.pop();
    renderTagChips();
    renderTagSuggestions();
  }
});

tagInput.addEventListener('input', () => {
  if (tagInput.value.includes(',')) {
    const parts = tagInput.value.split(',');
    const remainder = parts.pop() ?? '';
    addTagsFromText(parts.join(','));
    tagInput.value = remainder.trimStart();
  }

  renderTagSuggestions();
});

tagInput.addEventListener('blur', (event) => {
  if (
    event.relatedTarget instanceof Element &&
    event.relatedTarget.closest('#tag-suggestions')
  ) {
    return;
  }

  commitTagInput();
});

searchInput.addEventListener('input', () => {
  state.filters.search = searchInput.value.trim();
  updateSearchClearButton();
  renderActiveFilterChips();

  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    syncUrl();
    fetchItems();
  }, 300);
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  state.filters.search = '';
  applyFiltersNow();
  searchInput.focus();
});

typeFilterInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;

    state.filters.type = input.value;
    applyFiltersNow();
  });
});

tagFilterButton.addEventListener('click', () => {
  if (tagPopover.hidden) {
    openTagPopover();
  } else {
    closeTagPopover();
  }
});

tagPopoverClose.addEventListener('click', () => {
  closeTagPopover({ restoreFocus: true });
});

tagPopoverSearch.addEventListener('input', () => {
  renderTagOptions();
});

tagFilter.addEventListener('focusout', (event) => {
  if (
    !tagPopover.hidden &&
    event.relatedTarget instanceof Element &&
    !tagFilter.contains(event.relatedTarget)
  ) {
    closeTagPopover();
  }
});

document.addEventListener('click', (event) => {
  if (
    !tagPopover.hidden &&
    event.target instanceof Node &&
    !tagFilter.contains(event.target)
  ) {
    closeTagPopover();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !themeMenu.hidden) {
    event.preventDefault();
    closeThemeMenu({ restoreFocus: true });
    return;
  }

  if (event.key === 'Escape' && !tagPopover.hidden) {
    event.preventDefault();
    closeTagPopover({ restoreFocus: true });
  }
});

resetFiltersButton.addEventListener('click', () => {
  resetFilters();
  searchInput.focus();
});

window.addEventListener('popstate', applyFiltersFromUrl);

initTheme();
applyFiltersFromUrl();
refreshTagMeta();
