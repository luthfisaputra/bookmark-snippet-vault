import { initDom } from './dom.js';
import { initHeaderMenu } from './header-menu.js';
import { initFilterSheet } from './filter-sheet.js';
import { initTheme, initThemeControls } from './theme.js';
import { initItems, resetItemsForSession } from './items.js';
import {
  applyFiltersFromUrl,
  filterByTagFromCard,
  initFilters,
  refreshTagPopoverOptions,
  resetFilters,
  resetFiltersForSession,
  setView,
} from './filters.js';
import {
  initTags,
  refreshTagMeta,
  resetTagMetaForSession,
} from './tags.js';
import {
  initItemForm,
  openAddDialog,
  renderTagSuggestions,
  resetItemFormForSession,
  startEditingItem,
} from './item-form.js';
import {
  handleBookmarkAutofillInput,
  initTitleAutofill,
  invalidateTitleFetch,
  updateTitleFetchButton,
} from './title-autofill.js';
import { initDeleteDialog, openDeleteDialog } from './delete-dialog.js';
import {
  initTagManager,
  resetTagManagerForSession,
  syncTagManagerList,
} from './tag-manager.js';
import { initBackup, resetBackupForSession } from './backup.js';
import { clearPrivateCacheStorage, initPwa } from './pwa.js';
import {
  consumePendingAddFromUrl,
  initBookmarklet,
  openBookmarkletDialog,
} from './bookmarklet.js';
import { initShortcuts } from './shortcuts.js';
import { clearPreviewCacheForSession } from './preview.js';
import { showToast } from './ui.js';
import {
  initAccount,
  resetAccountForSession,
  syncAccountForUser,
} from './account.js';
import {
  initAdminInvites,
  resetAdminInvitesForSession,
  syncAdminInvitesForUser,
} from './admin-invites.js';
import { handleUnauthorized, initAuthGate } from './auth.js';
import { logout } from './api.js';
import { resetAppState, state } from './state.js';

const FILTER_URL_PARAMS = ['q', 'type', 'tag', 'view', 'sort'];
const THEME_STORAGE_KEY = 'vault-theme';
const AUTH_SYNC_CHANNEL = 'vault-auth-sync';
const AUTH_SYNC_STORAGE_KEY = 'vault-auth-event';

let appInitialized = false;
let appActive = false;
let isLoggingOut = false;
let authSyncChannel = null;

function initializeApp() {
  initItems({
    onTagSelect: filterByTagFromCard,
    onEditItem: startEditingItem,
    onDeleteItem: openDeleteDialog,
    onOpenAddItem: openAddDialog,
    onResetFilters: () => {
      resetFilters({ focusSearch: true });
    },
  });

  initTags({
    onTagMetaChange: (status) => {
      if (status === 'ready') {
        renderTagSuggestions();
      }
      refreshTagPopoverOptions();
      syncTagManagerList();
    },
  });

  initFilters({ onRequestTagRefresh: refreshTagMeta });
  initFilterSheet();
  initTagManager();

  initItemForm({
    onTypeChange: handleBookmarkAutofillInput,
    onInvalidateTitleFetch: invalidateTitleFetch,
    onSyncTitleFetch: updateTitleFetchButton,
  });
  initTitleAutofill();
  initDeleteDialog();
  initBackup();
  initBookmarklet();
  initShortcuts({
    onOpenAdd: () => openAddDialog(),
    onSetView: setView,
    onOpenBookmarklet: openBookmarkletDialog,
  });

  initTheme();
  initThemeControls();
  initHeaderMenu();
  initAccount();
  initAdminInvites();

  document
    .querySelector('#logout-button')
    ?.addEventListener('click', handleLogout);

  initAuthSync();
}

function handleExternalLogout() {
  if (!appActive) return;
  handleUnauthorized('Anda telah keluar.', { variant: 'success' });
}

function broadcastLogout() {
  try {
    authSyncChannel?.postMessage({ type: 'logout' });
  } catch {
    // BroadcastChannel bisa tidak tersedia; fallback storage tetap dicoba.
  }

  try {
    window.localStorage.setItem(
      AUTH_SYNC_STORAGE_KEY,
      JSON.stringify({ type: 'logout', at: Date.now() }),
    );
    window.localStorage.removeItem(AUTH_SYNC_STORAGE_KEY);
  } catch {
    // Penyimpanan browser bisa diblokir; sinkronisasi antar-tab dilewati.
  }
}

function initAuthSync() {
  if (typeof BroadcastChannel === 'function') {
    authSyncChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
    authSyncChannel.addEventListener('message', (event) => {
      if (event.data?.type === 'logout') {
        handleExternalLogout();
      }
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== AUTH_SYNC_STORAGE_KEY || !event.newValue) return;

    try {
      const payload = JSON.parse(event.newValue);
      if (payload?.type === 'logout') {
        handleExternalLogout();
      }
    } catch {
      // Ignore event dengan payload tidak valid.
    }
  });
}

function clearFilterParamsFromUrl() {
  const url = new URL(window.location.href);
  let changed = false;

  FILTER_URL_PARAMS.forEach((key) => {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  });

  if (!changed) return;

  const query = url.searchParams.toString();
  const nextUrl = `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;

  try {
    window.history.replaceState(window.history.state, '', nextUrl);
  } catch {
    // URL tetap dapat digunakan walau browser menolak replaceState.
  }
}

function clearPrivateStorage() {
  try {
    [window.localStorage, window.sessionStorage].forEach((storage) => {
      const keysToRemove = [];

      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (
          typeof key === 'string' &&
          key.startsWith('vault-') &&
          key !== THEME_STORAGE_KEY
        ) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach((key) => storage.removeItem(key));
    });
  } catch {
    // Penyimpanan browser bisa diblokir; pembersihan DOM/state tetap berjalan.
  }
}

function clearTransientUi() {
  document.querySelectorAll('dialog[open]').forEach((dialog) => {
    try {
      dialog.close();
    } catch {
      // Abaikan dialog yang tidak bisa ditutup secara programatik.
    }
  });

  const headerMenu = document.querySelector('#header-menu');
  const headerMenuButton = document.querySelector('#header-menu-button');
  if (headerMenu) headerMenu.hidden = true;
  headerMenuButton?.setAttribute('aria-expanded', 'false');

  const themeMenu = document.querySelector('#theme-menu');
  const themeButton = document.querySelector('#theme-button');
  if (themeMenu) themeMenu.hidden = true;
  themeButton?.setAttribute('aria-expanded', 'false');

  const deleteMessage = document.querySelector('#delete-dialog-message');
  if (deleteMessage) deleteMessage.textContent = '';

  const importError = document.querySelector('#import-error');
  if (importError) {
    importError.textContent = '';
    importError.hidden = true;
  }

  const tagManagerEmpty = document.querySelector('#tag-manager-empty');
  if (tagManagerEmpty) {
    tagManagerEmpty.textContent = '';
    tagManagerEmpty.hidden = true;
  }

  const toastRegion = document.querySelector('#toast-region');
  if (toastRegion) toastRegion.replaceChildren();

  document
    .querySelectorAll(
      '#auth-login-form input, #auth-register-form input, #auth-forgot-form input, #auth-reset-form input, #auth-resend-form input',
    )
    .forEach((input) => {
      input.value = '';
    });

  document.querySelectorAll('#auth-gate .field-error').forEach((error) => {
    error.textContent = '';
    error.hidden = true;
  });

  document
    .querySelectorAll('#auth-gate [aria-invalid="true"]')
    .forEach((field) => {
      field.removeAttribute('aria-invalid');
    });
}

function resetSessionData({ clearUrl = false } = {}) {
  resetAppState();
  clearTransientUi();

  if (appInitialized) {
    resetItemFormForSession();
    resetItemsForSession();
    resetTagMetaForSession();
    resetFiltersForSession();
    resetTagManagerForSession();
    resetBackupForSession();
    resetAccountForSession();
    resetAdminInvitesForSession();
    clearPreviewCacheForSession();
  }

  clearPrivateStorage();
  void clearPrivateCacheStorage();

  if (clearUrl) {
    clearFilterParamsFromUrl();
  }
}

function handleAppUnauthenticated(message, variant = 'error') {
  const wasActive = appActive;
  appActive = false;
  resetSessionData({ clearUrl: wasActive });

  if (wasActive && typeof message === 'string' && message.trim()) {
    showToast(message.trim(), variant);
  }
}

function handleAuthenticated(user) {
  appActive = true;
  resetSessionData({ clearUrl: false });
  state.user = user ?? null;

  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }

  syncAccountForUser(state.user);
  syncAdminInvitesForUser(state.user);

  const pendingAdd = consumePendingAddFromUrl();
  applyFiltersFromUrl();
  refreshTagMeta();
  if (pendingAdd) {
    openAddDialog(pendingAdd);
  }
}

async function handleLogout() {
  if (isLoggingOut) return;

  isLoggingOut = true;
  const logoutButton = document.querySelector('#logout-button');
  if (logoutButton) {
    logoutButton.disabled = true;
    logoutButton.setAttribute('aria-busy', 'true');
  }

  let message = 'Anda telah keluar.';
  let variant = 'success';

  try {
    await logout();
  } catch {
    message =
      'Data lokal sudah dibersihkan, tetapi server tidak dapat dihubungi untuk mengakhiri sesi. Periksa koneksi Anda.';
    variant = 'error';
  } finally {
    await clearPrivateCacheStorage();
    broadcastLogout();
    handleUnauthorized(message, { variant });
    isLoggingOut = false;

    if (logoutButton) {
      logoutButton.disabled = false;
      logoutButton.removeAttribute('aria-busy');
    }
  }
}

// Siapkan referensi DOM & PWA sebelum gerbang auth agar banner offline dan
// service worker tetap bekerja pada layar masuk.
initDom();
initPwa();

initAuthGate({
  onAuthenticated: handleAuthenticated,
  onUnauthenticated: handleAppUnauthenticated,
}).catch((error) => {
  console.error('Gagal memulai gerbang autentikasi:', error);
});
