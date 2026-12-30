const CACHE_VERSION = 'v13';
const CACHE_NAME = `vault-shell-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/style.css',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/fonts/instrument-sans-variable.woff2',
  '/fonts/instrument-serif-regular.woff2',
  '/fonts/instrument-serif-italic.woff2',
  '/fonts/jetbrains-mono-variable.woff2',
  '/js/account.js',
  '/js/admin-invites.js',
  '/js/api.js',
  '/js/auth.js',
  '/js/backup.js',
  '/js/bookmarklet.js',
  '/js/delete-dialog.js',
  '/js/dialogs.js',
  '/js/dom.js',
  '/js/filter-sheet.js',
  '/js/filters.js',
  '/js/header-menu.js',
  '/js/highlight.js',
  '/js/item-form.js',
  '/js/items.js',
  '/js/main.js',
  '/js/preview.js',
  '/js/pwa.js',
  '/js/shortcuts.js',
  '/js/state.js',
  '/js/tag-manager.js',
  '/js/tags.js',
  '/js/theme-init.js',
  '/js/theme.js',
  '/js/title-autofill.js',
  '/js/ui.js',
  '/js/utils.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function handleNavigationRequest(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    const fallback =
      (await cache.match('/index.html')) || (await cache.match('/'));
    if (fallback) {
      return fallback;
    }
    return Response.error();
  }
}

async function handleStaticRequest(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Jangan intercept atau cache request cross-origin.
  if (url.origin !== self.location.origin) {
    return;
  }

  // Jangan intercept atau cache endpoint API.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return;
  }

  // Biarkan pengecekan pembaruan service worker langsung ke jaringan.
  if (url.pathname === '/sw.js') {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  event.respondWith(handleStaticRequest(request));
});
