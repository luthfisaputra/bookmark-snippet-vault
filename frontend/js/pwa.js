import {
  installAppButton,
  offlineBanner,
  updateBanner,
  updateReloadButton,
} from './dom.js';
import { showToast } from './ui.js';

const OFFLINE_BANNER_AUTH_TEXT =
  'Anda sedang offline. Sambungkan ke internet untuk memeriksa sesi, masuk, dan memuat data Anda.';
const OFFLINE_BANNER_APP_TEXT =
  'Anda sedang offline. Kerangka aplikasi tetap tersedia, tetapi memuat atau menyimpan data memerlukan koneksi.';

let waitingWorker = null;
let shouldReloadOnControllerChange = false;
let isReloading = false;
let deferredInstallPrompt = null;
let accessSyncObserver = null;

function isStandaloneMode() {
  const matchesDisplayMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isIosStandalone = window.navigator.standalone === true;
  return matchesDisplayMode || isIosStandalone;
}

function hideInstallButton() {
  if (!installAppButton) {
    return;
  }
  installAppButton.hidden = true;
  installAppButton.disabled = false;
}

function showInstallButton() {
  if (!installAppButton || isStandaloneMode() || !deferredInstallPrompt) {
    return;
  }
  installAppButton.hidden = false;
  installAppButton.disabled = false;
}

function initInstallPrompt() {
  hideInstallButton();

  if (!installAppButton) {
    return;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    if (isStandaloneMode()) {
      deferredInstallPrompt = null;
      hideInstallButton();
      return;
    }
    deferredInstallPrompt = event;
    showInstallButton();
  });

  installAppButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      hideInstallButton();
      return;
    }

    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    installAppButton.disabled = true;

    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      // Abaikan jika prompt pemasangan dibatalkan atau gagal dibuka.
    } finally {
      hideInstallButton();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    hideInstallButton();
    showToast('Aplikasi berhasil dipasang.');
  });

  if (typeof window.matchMedia === 'function') {
    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const handleStandaloneChange = () => {
      if (standaloneMedia.matches) {
        deferredInstallPrompt = null;
        hideInstallButton();
      }
    };
    if (typeof standaloneMedia.addEventListener === 'function') {
      standaloneMedia.addEventListener('change', handleStandaloneChange);
    }
  }
}

function syncOfflineBanner() {
  if (!offlineBanner) {
    return;
  }

  const isOffline = navigator.onLine === false;
  offlineBanner.hidden = !isOffline;

  if (!isOffline) {
    return;
  }

  const isAuthLocked = document.body.classList.contains('auth-locked');
  const text = offlineBanner.querySelector('.status-banner-text');
  if (text) {
    text.textContent = isAuthLocked
      ? OFFLINE_BANNER_AUTH_TEXT
      : OFFLINE_BANNER_APP_TEXT;
  }
}

function observeAuthStateForBanner() {
  if (
    accessSyncObserver ||
    typeof MutationObserver !== 'function' ||
    !document.body
  ) {
    return;
  }

  accessSyncObserver = new MutationObserver(() => {
    syncOfflineBanner();
  });
  accessSyncObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
}

const SHELL_PATH_PATTERNS = [
  /^\/$/,
  /^\/index\.html$/,
  /^\/style\.css$/,
  /^\/manifest\.webmanifest$/,
  /^\/icons\/[A-Za-z0-9._-]+$/,
  /^\/fonts\/[A-Za-z0-9._-]+$/,
  /^\/js\/[A-Za-z0-9._-]+\.js$/,
];

function isShellAssetPath(pathname) {
  return SHELL_PATH_PATTERNS.some((pattern) => pattern.test(pathname));
}

function isPrivateCacheRequest(requestUrl) {
  let url;
  try {
    url = new URL(requestUrl, window.location.href);
  } catch {
    return true;
  }

  if (url.origin !== window.location.origin) return true;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return true;
  if (url.search || url.hash) return true;
  return !isShellAssetPath(url.pathname);
}

// Pastikan Cache Storage hanya menyimpan aset shell statis setelah logout.
export async function clearPrivateCacheStorage() {
  if (typeof caches === 'undefined') {
    return;
  }

  try {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames.map(async (cacheName) => {
        if (!cacheName.startsWith('vault-shell-')) {
          await caches.delete(cacheName);
          return;
        }

        const cache = await caches.open(cacheName);
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((request) => isPrivateCacheRequest(request.url))
            .map((request) => cache.delete(request)),
        );
      }),
    );
  } catch {
    // Cache Storage bisa diblokir; pembersihan state/DOM tetap berjalan.
  }
}

function showUpdateBanner(worker) {
  if (!updateBanner || !worker) {
    return;
  }
  waitingWorker = worker;
  if (updateReloadButton) {
    updateReloadButton.disabled = false;
  }
  updateBanner.hidden = false;
}

function trackInstallingWorker(worker) {
  if (!worker) {
    return;
  }
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      showUpdateBanner(worker);
    }
  });
}

function bindUpdateReload(getRegistration) {
  if (!updateReloadButton) {
    return;
  }

  updateReloadButton.addEventListener('click', () => {
    const registration = getRegistration();
    const targetWorker = registration?.waiting || waitingWorker;
    if (!targetWorker) {
      return;
    }

    updateReloadButton.disabled = true;
    shouldReloadOnControllerChange = true;
    targetWorker.postMessage({ type: 'SKIP_WAITING' });
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    return;
  }

  let currentRegistration = null;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!shouldReloadOnControllerChange || isReloading) {
      return;
    }
    isReloading = true;
    window.location.reload();
  });

  bindUpdateReload(() => currentRegistration);

  navigator.serviceWorker
    .register('/sw.js')
    .then((registration) => {
      currentRegistration = registration;

      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner(registration.waiting);
      }

      if (registration.installing) {
        trackInstallingWorker(registration.installing);
      }

      registration.addEventListener('updatefound', () => {
        trackInstallingWorker(registration.installing);
      });
    })
    .catch(() => {
      // Abaikan kegagalan registrasi SW agar aplikasi tetap berjalan normal.
    });
}

export function initPwa() {
  syncOfflineBanner();
  observeAuthStateForBanner();
  window.addEventListener('offline', syncOfflineBanner);
  window.addEventListener('online', syncOfflineBanner);
  initInstallPrompt();
  registerServiceWorker();
}
