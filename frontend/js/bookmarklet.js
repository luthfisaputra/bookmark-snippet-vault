import {
  bookmarkletClose,
  bookmarkletCode,
  bookmarkletCopy,
  bookmarkletDialog,
  bookmarkletDone,
  bookmarkletLink,
  getButtonLabel,
  openBookmarkletButton,
} from './dom.js';
import { getSafeHttpUrl } from './utils.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';

const MAX_PREFILL_TITLE_LENGTH = 150;
let lastTrigger = null;
let copyFeedbackTimer = null;

export function buildBookmarkletCode(origin = window.location.origin) {
  const base = JSON.stringify(`${origin}/?add=1&url=`);
  return `javascript:(function(){window.open(${base}+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title),'_blank','noopener,noreferrer');})();`;
}

function updateBookmarkletOutputs() {
  const code = buildBookmarkletCode();
  bookmarkletLink.setAttribute('href', code);
  bookmarkletCode.value = code;
}

export function consumePendingAddFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const hasAddParams =
    params.has('add') || params.has('url') || params.has('title');

  if (!hasAddParams) {
    return null;
  }

  const shouldAdd = params.get('add') === '1';
  const rawUrl = params.get('url') ?? '';
  const rawTitle = params.get('title') ?? '';

  params.delete('add');
  params.delete('url');
  params.delete('title');

  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, '', nextUrl);
  }

  if (!shouldAdd) {
    return null;
  }

  const safeUrl = getSafeHttpUrl(rawUrl);
  if (!safeUrl) {
    return null;
  }

  const title = rawTitle.trim().slice(0, MAX_PREFILL_TITLE_LENGTH);
  return {
    type: 'bookmark',
    url: safeUrl,
    title,
  };
}

async function copyBookmarkletCode() {
  const text = bookmarkletCode.value;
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
    showToast(
      'Gagal menyalin kode bookmarklet. Silakan salin secara manual.',
      'error',
    );
    return;
  }

  const label = getButtonLabel(bookmarkletCopy);
  label.textContent = 'Tersalin';
  bookmarkletCopy.classList.add('copied');
  showToast('Kode bookmarklet berhasil disalin ke clipboard.');

  window.clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = window.setTimeout(() => {
    label.textContent = 'Salin kode';
    bookmarkletCopy.classList.remove('copied');
    copyFeedbackTimer = null;
  }, 1800);
}

export function openBookmarkletDialog() {
  if (bookmarkletDialog.open) return;

  lastTrigger =
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
      ? document.activeElement
      : openBookmarkletButton;

  updateBookmarkletOutputs();
  bookmarkletDialog.showModal();
  bookmarkletCopy.focus();
}

function closeBookmarkletDialog() {
  if (bookmarkletDialog.open) {
    bookmarkletDialog.close();
  }
}

function handleBookmarkletDialogClosed() {
  const trigger = lastTrigger;
  lastTrigger = null;

  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

export function initBookmarklet() {
  updateBookmarkletOutputs();

  openBookmarkletButton.addEventListener('click', openBookmarkletDialog);
  bookmarkletClose.addEventListener('click', closeBookmarkletDialog);
  bookmarkletDone.addEventListener('click', closeBookmarkletDialog);
  bookmarkletCopy.addEventListener('click', copyBookmarkletCode);

  bookmarkletLink.addEventListener('click', (event) => {
    event.preventDefault();
    showToast('Seret tombol "Simpan ke Vault" ke bilah bookmark browser Anda.');
  });

  bookmarkletCode.addEventListener('focus', () => {
    bookmarkletCode.select();
  });

  addBackdropClose(bookmarkletDialog, closeBookmarkletDialog);

  bookmarkletDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(bookmarkletDialog, event);
  });

  bookmarkletDialog.addEventListener('close', handleBookmarkletDialogClosed);
}
