import {
  itemDialog,
  titleError,
  titleFetchButton,
  titleFetchError,
  titleFetchStatus,
  titleInput,
  urlInput,
} from './dom.js';
import { state } from './state.js';
import { getLinkPreview } from './preview.js';
import {
  clearFieldError,
  clearFormError,
  getSelectedType,
} from './item-form.js';

// Judul otomatis dari link
export function getValidBookmarkUrl(rawValue) {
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

export function updateTitleFetchButton() {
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

export function invalidateTitleFetch() {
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

export function handleBookmarkAutofillInput() {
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

export function initTitleAutofill() {
  titleInput.addEventListener('input', () => {
    state.titleManual = true;
    state.autoFilledTitle = null;
    if (state.titleFetchPending || state.titleFetchTimer !== null) {
      invalidateTitleFetch();
    }
    clearFieldError(titleInput, titleError);
  });

  urlInput.addEventListener('input', handleBookmarkAutofillInput);

  titleFetchButton.addEventListener('click', () => {
    if (state.titleFetchPending) return;
    fetchTitleFromLink({ explicit: true });
  });
}
