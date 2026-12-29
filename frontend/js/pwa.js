import {
  installAppButton,
  offlineBanner,
  updateBanner,
  updateReloadButton,
} from './dom.js';
import { showToast } from './ui.js';

let waitingWorker = null;
let shouldReloadOnControllerChange = false;
let isReloading = false;
let deferredInstallPrompt = null;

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
  offlineBanner.hidden = navigator.onLine !== false;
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
  window.addEventListener('offline', syncOfflineBanner);
  window.addEventListener('online', syncOfflineBanner);
  initInstallPrompt();
  registerServiceWorker();
}
