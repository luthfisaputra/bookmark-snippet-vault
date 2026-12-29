import {
  searchInput,
  shortcutsClose,
  shortcutsDialog,
  shortcutsDone,
  shortcutsOpenButton,
} from './dom.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';

let lastTrigger = null;
let hooks = {
  onOpenAdd: null,
  onSetView: null,
  onOpenBookmarklet: null,
};

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;

  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    ),
  );
}

function hasOpenDialog() {
  return Boolean(document.querySelector('dialog[open]'));
}

export function openShortcutsDialog() {
  if (shortcutsDialog.open) return;

  lastTrigger =
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
      ? document.activeElement
      : shortcutsOpenButton;

  shortcutsDialog.showModal();
  shortcutsDone.focus();
}

function closeShortcutsDialog() {
  if (shortcutsDialog.open) {
    shortcutsDialog.close();
  }
}

function handleShortcutsDialogClosed() {
  const trigger = lastTrigger;
  lastTrigger = null;

  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

function handleGlobalKeydown(event) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.keyCode === 229
  ) {
    return;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (isEditableTarget(event.target)) return;
  if (hasOpenDialog()) return;

  const key = event.key;

  if (key === '/') {
    event.preventDefault();
    searchInput.focus();
    return;
  }

  if (key === '?') {
    event.preventDefault();
    openShortcutsDialog();
    return;
  }

  switch (key.toLowerCase()) {
    case 'n':
      event.preventDefault();
      hooks.onOpenAdd?.();
      break;
    case 'b':
      event.preventDefault();
      hooks.onOpenBookmarklet?.();
      break;
    case '1':
      event.preventDefault();
      hooks.onSetView?.('active');
      break;
    case '2':
      event.preventDefault();
      hooks.onSetView?.('favorites');
      break;
    case '3':
      event.preventDefault();
      hooks.onSetView?.('archived');
      break;
    case '4':
      event.preventDefault();
      hooks.onSetView?.('trash');
      break;
    default:
      break;
  }
}

export function initShortcuts(handlers = {}) {
  hooks = { ...hooks, ...handlers };

  shortcutsOpenButton.addEventListener('click', openShortcutsDialog);
  shortcutsClose.addEventListener('click', closeShortcutsDialog);
  shortcutsDone.addEventListener('click', closeShortcutsDialog);

  addBackdropClose(shortcutsDialog, closeShortcutsDialog);

  shortcutsDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(shortcutsDialog, event);
  });

  shortcutsDialog.addEventListener('close', handleShortcutsDialogClosed);

  document.addEventListener('keydown', handleGlobalKeydown);
}
