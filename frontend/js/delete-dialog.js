import {
  deleteCancel,
  deleteConfirm,
  deleteConfirmLabel,
  deleteDialog,
  deleteDialogMessage,
  deleteError,
} from './dom.js';
import { state } from './state.js';
import { deleteItem } from './api.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { fetchItems, focusItemsHeading } from './items.js';
import { refreshTagMeta } from './tags.js';

function setDeleteDialogBusy(isBusy) {
  deleteConfirm.disabled = isBusy;
  deleteCancel.disabled = isBusy;
  deleteConfirmLabel.textContent = isBusy ? 'Menghapus…' : 'Hapus item';

  if (isBusy) {
    deleteDialog.setAttribute('aria-busy', 'true');
  } else {
    deleteDialog.removeAttribute('aria-busy');
  }
}

export function openDeleteDialog(item) {
  if (deleteDialog.open) return;

  state.pendingDeleteItem = item;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteDialogMessage.textContent = `Item "${item.title}" akan dihapus dari vault.`;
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

  state.isDeleting = true;
  setDeleteDialogBusy(true);
  deleteError.textContent = '';
  deleteError.hidden = true;

  let showInlineError = false;

  try {
    await deleteItem(item.id);

    state.pendingDeleteItem = null;
    deleteDialog.close();
    showToast('Item berhasil dihapus.');
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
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
    state.isDeleting = false;
    setDeleteDialogBusy(false);

    if (showInlineError && deleteDialog.open) {
      deleteCancel.focus();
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
    state.isDeleting = false;
    deleteError.textContent = '';
    deleteError.hidden = true;
    deleteConfirm.disabled = false;
    deleteCancel.disabled = false;
    deleteConfirmLabel.textContent = 'Hapus item';
    deleteDialog.removeAttribute('aria-busy');
  });
}
