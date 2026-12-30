import {
  tagManagerClose,
  tagManagerDialog,
  tagManagerDone,
  tagManagerEmpty,
  tagManagerList,
  tagManagerOpen,
} from './dom.js';
import { state } from './state.js';
import { renameTag, removeTag } from './api.js';
import { cleanTag } from './utils.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { fetchItems } from './items.js';
import { refreshTagMeta } from './tags.js';
import {
  applyTagChangeToActiveFilter,
  closeTagPopover,
  openTagPopover,
} from './filters.js';

let editingKey = null;
let editingDraft = '';
let confirmingKey = null;
let busyKey = null;
let busyAction = null;
let restorePopoverOnClose = false;
const rowErrors = new Map();

function getTagKey(tag) {
  return tag.trim().toLowerCase();
}

function getErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return 'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.';
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

function findRow(key) {
  return (
    Array.from(tagManagerList.children).find(
      (row) => row.dataset.tagKey === key,
    ) ?? null
  );
}

function setRowError(key, message) {
  if (message) {
    rowErrors.set(key, message);
  } else {
    rowErrors.delete(key);
  }

  const row = findRow(key);
  const errorElement = row?.querySelector('.tag-manager-error');
  const input = row?.querySelector('.tag-manager-input');

  if (errorElement) {
    errorElement.textContent = message ?? '';
    errorElement.hidden = !message;
  }

  if (input instanceof HTMLElement) {
    if (message) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }
}

function createErrorElement(key, message) {
  const errorElement = document.createElement('p');
  errorElement.className = 'field-error tag-manager-error';
  errorElement.id = `tag-manager-error-${key.replace(/[^a-z0-9_-]/g, '-')}`;
  errorElement.setAttribute('role', 'alert');
  errorElement.textContent = message ?? '';
  errorElement.hidden = !message;
  return errorElement;
}

function createRenameForm({ tag, key, index, isBusy }) {
  const form = document.createElement('form');
  form.className = 'tag-manager-edit';
  form.noValidate = true;

  const title = document.createElement('p');
  title.className = 'tag-manager-edit-title';
  title.textContent = `Ubah nama #${tag}`;

  const controls = document.createElement('div');
  controls.className = 'tag-manager-edit-controls';

  const inputId = `tag-rename-input-${index}`;
  const errorElementId = `tag-manager-error-${key.replace(/[^a-z0-9_-]/g, '-')}`;

  const label = document.createElement('label');
  label.className = 'visually-hidden';
  label.htmlFor = inputId;
  label.textContent = `Nama baru untuk tag ${tag}`;

  const input = document.createElement('input');
  input.type = 'text';
  input.id = inputId;
  input.className = 'tag-manager-input';
  input.value = editingDraft;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.disabled = isBusy;
  input.setAttribute('aria-describedby', errorElementId);

  if (rowErrors.has(key)) {
    input.setAttribute('aria-invalid', 'true');
  }

  input.addEventListener('input', () => {
    editingDraft = input.value;
    if (rowErrors.has(key)) {
      setRowError(key, '');
    }
  });

  const actions = document.createElement('div');
  actions.className = 'tag-manager-actions';

  const saveButton = document.createElement('button');
  saveButton.type = 'submit';
  saveButton.className = 'btn btn-primary btn-sm';
  saveButton.disabled = isBusy;
  saveButton.textContent =
    isBusy && busyAction === 'rename' ? 'Menyimpan…' : 'Simpan';

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'btn btn-secondary btn-sm';
  cancelButton.dataset.action = 'cancel-rename';
  cancelButton.disabled = isBusy;
  cancelButton.textContent = 'Batal';

  actions.append(saveButton, cancelButton);
  controls.append(input, actions);
  form.append(title, label, controls);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitRename(tag, input);
  });

  cancelButton.addEventListener('click', () => {
    cancelEditing(tag);
  });

  return form;
}

function createNormalRow({ tag, count, key }) {
  const row = document.createElement('div');
  row.className = 'tag-manager-row';

  const info = document.createElement('div');
  info.className = 'tag-manager-info';

  const name = document.createElement('span');
  name.className = 'tag-manager-name';
  name.textContent = `#${tag}`;

  const countElement = document.createElement('span');
  countElement.className = 'tag-manager-count';
  countElement.textContent = `${count} item`;

  info.append(name, countElement);

  const actions = document.createElement('div');
  actions.className = 'tag-manager-actions';

  const renameButton = document.createElement('button');
  renameButton.type = 'button';
  renameButton.className = 'btn btn-secondary btn-sm';
  renameButton.dataset.action = 'rename';
  renameButton.setAttribute('aria-label', `Ubah nama tag ${tag}`);
  renameButton.textContent = 'Ubah nama';
  renameButton.addEventListener('click', () => {
    startEditing(tag);
  });

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'btn btn-ghost btn-sm tag-manager-delete';
  deleteButton.dataset.action = 'delete';
  deleteButton.setAttribute('aria-label', `Hapus tag ${tag}`);
  deleteButton.textContent = 'Hapus';
  deleteButton.addEventListener('click', () => {
    startConfirmDelete(tag);
  });

  actions.append(renameButton, deleteButton);
  row.append(info, actions);
  return row;
}

function createConfirmBlock({ tag, key, isBusy }) {
  const wrapper = document.createElement('div');
  wrapper.className = 'tag-manager-confirm';

  const message = document.createElement('p');
  message.className = 'tag-manager-confirm-text';
  message.textContent = `Hapus tag #${tag} dari semua item?`;

  const actions = document.createElement('div');
  actions.className = 'tag-manager-actions';

  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'btn btn-danger btn-sm';
  confirmButton.dataset.action = 'confirm-delete';
  confirmButton.disabled = isBusy;
  confirmButton.textContent =
    isBusy && busyAction === 'delete' ? 'Menghapus…' : 'Hapus tag';

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'btn btn-secondary btn-sm';
  cancelButton.dataset.action = 'cancel-delete';
  cancelButton.disabled = isBusy;
  cancelButton.textContent = 'Batal';

  confirmButton.addEventListener('click', () => {
    confirmDelete(tag);
  });

  cancelButton.addEventListener('click', () => {
    cancelConfirmDelete(tag);
  });

  actions.append(confirmButton, cancelButton);
  wrapper.append(message, actions);
  return wrapper;
}

function renderTagManagerList() {
  const entries = Array.isArray(state.tagCounts) ? state.tagCounts : [];
  const keys = new Set(entries.map((entry) => getTagKey(entry.tag)));

  if (editingKey && !keys.has(editingKey)) {
    editingKey = null;
    editingDraft = '';
  }
  if (confirmingKey && !keys.has(confirmingKey)) {
    confirmingKey = null;
  }

  tagManagerList.replaceChildren();

  if (entries.length === 0) {
    tagManagerEmpty.textContent =
      state.tagMetaStatus === 'loading'
        ? 'Memuat tag…'
        : state.tagMetaStatus === 'error'
          ? 'Daftar tag belum bisa dimuat.'
          : 'Belum ada tag tersimpan.';
    tagManagerEmpty.hidden = false;
    return;
  }

  tagManagerEmpty.hidden = true;

  entries.forEach(({ tag, count }, index) => {
    const key = getTagKey(tag);
    const isBusy = busyKey === key;
    const item = document.createElement('li');
    item.className = 'tag-manager-item';
    item.dataset.tagKey = key;

    if (isBusy) {
      item.setAttribute('aria-busy', 'true');
    }

    if (editingKey === key) {
      item.append(
        createRenameForm({ tag, key, index, isBusy }),
        createErrorElement(key, rowErrors.get(key)),
      );
      tagManagerList.append(item);
      return;
    }

    item.append(createNormalRow({ tag, count, key }));

    if (confirmingKey === key) {
      item.append(createConfirmBlock({ tag, key, isBusy }));
    }

    if (rowErrors.has(key)) {
      item.append(createErrorElement(key, rowErrors.get(key)));
    }

    tagManagerList.append(item);
  });
}

function focusElement(element) {
  if (element instanceof HTMLElement) {
    element.focus();
  }
}

function focusRowAction(key, action) {
  const row = findRow(key);
  const button = row?.querySelector(`[data-action="${action}"]`);
  if (button instanceof HTMLElement && !button.disabled) {
    button.focus();
    return true;
  }
  return false;
}

function focusAfterOperation(preferredKey) {
  if (preferredKey && focusRowAction(preferredKey, 'rename')) return;
  if (preferredKey && focusRowAction(preferredKey, 'delete')) return;
  const firstAction = tagManagerList.querySelector('[data-action="rename"]');
  if (firstAction instanceof HTMLElement) {
    firstAction.focus();
  } else {
    focusElement(tagManagerClose);
  }
}

function startEditing(tag) {
  if (busyKey) return;

  const key = getTagKey(tag);
  editingKey = key;
  editingDraft = tag;
  confirmingKey = null;
  setRowError(key, '');
  renderTagManagerList();

  const row = findRow(key);
  const input = row?.querySelector('.tag-manager-input');
  if (input instanceof HTMLInputElement) {
    input.focus();
    input.select();
  }
}

function cancelEditing(tag) {
  if (busyKey) return;

  const key = getTagKey(tag);
  editingKey = null;
  editingDraft = '';
  setRowError(key, '');
  renderTagManagerList();
  focusRowAction(key, 'rename');
}

function startConfirmDelete(tag) {
  if (busyKey) return;

  const key = getTagKey(tag);
  confirmingKey = key;
  editingKey = null;
  editingDraft = '';
  setRowError(key, '');
  renderTagManagerList();
  focusRowAction(key, 'confirm-delete');
}

function cancelConfirmDelete(tag) {
  if (busyKey) return;

  const key = getTagKey(tag);
  confirmingKey = null;
  setRowError(key, '');
  renderTagManagerList();
  focusRowAction(key, 'delete');
}

async function submitRename(oldTag, input) {
  if (busyKey) return;

  const key = getTagKey(oldTag);
  const newName = cleanTag(input.value);

  if (!newName) {
    setRowError(key, 'Nama tag tidak boleh kosong.');
    input.focus();
    return;
  }

  if (newName.includes(',')) {
    setRowError(key, 'Nama tag tidak boleh mengandung koma.');
    input.focus();
    return;
  }

  if (newName === oldTag) {
    cancelEditing(oldTag);
    return;
  }

  const newKey = getTagKey(newName);
  const isMerge =
    newKey !== key &&
    state.tagCounts.some((entry) => getTagKey(entry.tag) === newKey);

  const sessionEpoch = state.sessionEpoch;
  setRowError(key, '');
  editingDraft = input.value;
  busyKey = key;
  busyAction = 'rename';
  renderTagManagerList();

  try {
    await renameTag(oldTag, newName);
    if (sessionEpoch !== state.sessionEpoch) return;

    applyTagChangeToActiveFilter(oldTag, newName);
    editingKey = null;
    editingDraft = '';
    busyKey = null;
    busyAction = null;

    showToast(
      isMerge
        ? `Tag #${oldTag} digabungkan ke #${newName}.`
        : `Tag #${oldTag} diganti nama menjadi #${newName}.`,
    );

    await refreshTagMeta();
    fetchItems();

    if (tagManagerDialog.open) {
      renderTagManagerList();
      focusAfterOperation(newKey);
    }
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;
    busyKey = null;
    busyAction = null;
    const message = getErrorMessage(
      error,
      'Gagal mengganti nama tag. Coba lagi.',
    );
    rowErrors.set(key, message);
    showToast(message, 'error');

    if (tagManagerDialog.open) {
      renderTagManagerList();
      const row = findRow(key);
      const nextInput = row?.querySelector('.tag-manager-input');
      focusElement(nextInput);
    }
  }
}

async function confirmDelete(tag) {
  if (busyKey) return;

  const key = getTagKey(tag);
  const sessionEpoch = state.sessionEpoch;
  setRowError(key, '');
  busyKey = key;
  busyAction = 'delete';
  renderTagManagerList();

  try {
    await removeTag(tag);
    if (sessionEpoch !== state.sessionEpoch) return;

    applyTagChangeToActiveFilter(tag, '');
    confirmingKey = null;
    busyKey = null;
    busyAction = null;

    showToast(`Tag #${tag} dihapus dari semua item.`);

    await refreshTagMeta();
    fetchItems();

    if (tagManagerDialog.open) {
      renderTagManagerList();
      focusAfterOperation(null);
    }
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;
    busyKey = null;
    busyAction = null;
    const message = getErrorMessage(error, 'Gagal menghapus tag. Coba lagi.');
    rowErrors.set(key, message);
    showToast(message, 'error');

    if (tagManagerDialog.open) {
      renderTagManagerList();
      if (!focusRowAction(key, 'confirm-delete')) {
        focusElement(tagManagerClose);
      }
    }
  }
}

export function syncTagManagerList() {
  if (tagManagerDialog.open) {
    renderTagManagerList();
  }
}

// Bersihkan state internal dialog kelola tag saat sesi berakhir.
export function resetTagManagerForSession() {
  editingKey = null;
  editingDraft = '';
  confirmingKey = null;
  busyKey = null;
  busyAction = null;
  restorePopoverOnClose = false;
  rowErrors.clear();

  if (tagManagerDialog?.open) {
    tagManagerDialog.close();
  }

  tagManagerList?.replaceChildren();
  if (tagManagerEmpty) {
    tagManagerEmpty.textContent = '';
    tagManagerEmpty.hidden = true;
  }
}

export function openTagManagerDialog() {
  if (tagManagerDialog.open) return;

  editingKey = null;
  editingDraft = '';
  confirmingKey = null;
  busyKey = null;
  busyAction = null;
  rowErrors.clear();

  renderTagManagerList();
  tagManagerDialog.showModal();
  focusElement(tagManagerClose);

  if (state.tagMetaStatus === 'error') {
    refreshTagMeta();
  }
}

function requestCloseTagManager() {
  if (busyKey !== null) return;
  if (tagManagerDialog.open) {
    tagManagerDialog.close();
  }
}

function handleTagManagerClosed() {
  editingKey = null;
  editingDraft = '';
  confirmingKey = null;
  busyKey = null;
  busyAction = null;
  rowErrors.clear();
  tagManagerList.replaceChildren();
  tagManagerEmpty.hidden = true;
  tagManagerEmpty.textContent = '';

  if (restorePopoverOnClose) {
    restorePopoverOnClose = false;
    openTagPopover();
    focusElement(tagManagerOpen);
  }
}

export function initTagManager() {
  tagManagerOpen.addEventListener('click', () => {
    restorePopoverOnClose = true;
    closeTagPopover();
    openTagManagerDialog();
  });

  tagManagerClose.addEventListener('click', requestCloseTagManager);
  tagManagerDone.addEventListener('click', requestCloseTagManager);
  addBackdropClose(tagManagerDialog, requestCloseTagManager);

  tagManagerDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(tagManagerDialog, event);
  });

  tagManagerDialog.addEventListener('cancel', (event) => {
    if (busyKey !== null) {
      event.preventDefault();
    }
  });

  tagManagerDialog.addEventListener('close', handleTagManagerClosed);
}
