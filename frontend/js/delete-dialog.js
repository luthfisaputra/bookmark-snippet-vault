import {
  deleteCancel,
  deleteConfirm,
  deleteConfirmLabel,
  deleteDialog,
  deleteDialogHint,
  deleteDialogMessage,
  deleteDialogTitle,
  deleteError,
} from './dom.js';
import { state } from './state.js';
import { deleteItem } from './api.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { fetchItems, focusItemsHeading } from './items.js';
import { refreshTagMeta } from './tags.js';

const DELETE_MODES = {
  trash: {
    title: 'Pindahkan ke sampah?',
    hint: 'Item masih bisa dipulihkan dari Sampah.',
    confirmLabel: 'Pindahkan ke sampah',
    busyLabel: 'Memindahkan…',
    successToast: 'Item dipindahkan ke sampah.',
  },
  permanent: {
    title: 'Hapus permanen item?',
    hint: 'Tindakan ini tidak dapat dibatalkan.',
    confirmLabel: 'Hapus permanen',
    busyLabel: 'Menghapus…',
    successToast: 'Item dihapus permanen.',
  },
};

function getDeleteModeConfig(mode = state.pendingDeleteMode) {
  return DELETE_MODES[mode] ?? DELETE_MODES.trash;
}

function setDeleteDialogBusy(isBusy, mode = state.pendingDeleteMode) {
  const config = getDeleteModeConfig(mode);

  deleteConfirm.disabled = isBusy;
  deleteCancel.disabled = isBusy;
  deleteConfirmLabel.textContent = isBusy
    ? config.busyLabel
    : config.confirmLabel;

  if (isBusy) {
    deleteDialog.setAttribute('aria-busy', 'true');
  } else {
    deleteDialog.removeAttribute('aria-busy');
  }
}

function applyDeleteDialogMode(mode) {
  const config = getDeleteModeConfig(mode);

  deleteDialog.dataset.mode = mode;
  deleteDialogTitle.textContent = config.title;
  deleteDialogHint.textContent = config.hint;
  deleteConfirmLabel.textContent = config.confirmLabel;
}

export function openDeleteDialog(item, { permanent = false } = {}) {
  if (deleteDialog.open) return;

  const mode = permanent === true ? 'permanent' : 'trash';

  state.pendingDeleteItem = item;
  state.pendingDeleteMode = mode;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteDialogMessage.textContent =
    mode === 'permanent'
      ? `Item "${item.title}" akan dihapus permanen.`
      : `Item "${item.title}" akan dipindahkan ke sampah.`;
  applyDeleteDialogMode(mode);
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

  const mode = state.pendingDeleteMode;
  const permanent = mode === 'permanent';
  const config = getDeleteModeConfig(mode);
  const sessionEpoch = state.sessionEpoch;

  state.isDeleting = true;
  setDeleteDialogBusy(true, mode);
  deleteError.textContent = '';
  deleteError.hidden = true;

  let showInlineError = false;

  try {
    await deleteItem(item.id, { permanent });
    if (sessionEpoch !== state.sessionEpoch) return;

    state.pendingDeleteItem = null;
    deleteDialog.close();
    showToast(config.successToast);
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;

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
    if (sessionEpoch === state.sessionEpoch) {
      state.isDeleting = false;
      setDeleteDialogBusy(false, mode);

      if (showInlineError && deleteDialog.open) {
        deleteCancel.focus();
      }
    }
  }
}

export function initDeleteDialog() {
  deleteCancel.addEventListener('click', closeDeleteDialog);
  deleteConfirm.addEventListener('click', confirmDeleteItem);

  addBackdropClose(deleteDialog, closeDeleteDialog);

  deleteDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(deleteDialog, event);
  });

  deleteDialog.addEventListener('cancel', (event) => {
    if (state.isDeleting) {
      event.preventDefault();
    }
  });

  deleteDialog.addEventListener('close', () => {
    state.pendingDeleteItem = null;
    state.pendingDeleteMode = 'trash';
    state.isDeleting = false;
    deleteError.textContent = '';
    deleteError.hidden = true;
    deleteConfirm.disabled = false;
    deleteCancel.disabled = false;
    deleteDialog.dataset.mode = 'trash';
    deleteConfirmLabel.textContent = DELETE_MODES.trash.confirmLabel;
    deleteDialog.removeAttribute('aria-busy');
  });
}
