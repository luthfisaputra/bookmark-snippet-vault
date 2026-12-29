import { offlineBanner, updateBanner, updateReloadButton } from './dom.js';

let waitingWorker = null;
let shouldReloadOnControllerChange = false;
let isReloading = false;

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
  registerServiceWorker();
}
