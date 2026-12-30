import {
  exportBackupButton,
  getButtonLabel,
  importBackupButton,
  importCancel,
  importDialog,
  importDialogClose,
  importError,
  importFile,
  importForm,
  importModeInputs,
  importReplaceWarning,
  importSubmit,
} from './dom.js';
import { exportBackup, importBackup } from './api.js';
import { state } from './state.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { fetchItems, focusItemsHeading } from './items.js';
import { refreshTagMeta } from './tags.js';

let isExporting = false;
let isImporting = false;
let importTrigger = null;
let focusHeadingOnClose = false;

function getErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return 'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.';
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

function formatDateStamp(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

function setExportBusy(isBusy) {
  isExporting = isBusy;
  exportBackupButton.disabled = isBusy;
  const label = getButtonLabel(exportBackupButton);
  label.textContent = isBusy ? 'Mengekspor…' : 'Ekspor';

  if (isBusy) {
    exportBackupButton.setAttribute('aria-busy', 'true');
  } else {
    exportBackupButton.removeAttribute('aria-busy');
  }
}

async function handleExport() {
  if (isExporting) return;

  const sessionEpoch = state.sessionEpoch;
  setExportBusy(true);

  try {
    const data = await exportBackup();
    if (sessionEpoch !== state.sessionEpoch) return;

    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
      throw new Error('Format backup dari server tidak valid.');
    }

    downloadJson(data, `vault-backup-${formatDateStamp()}.json`);
    showToast('Backup berhasil diekspor.');
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;

    showToast(
      getErrorMessage(error, 'Gagal mengekspor backup. Coba lagi.'),
      'error',
    );
  } finally {
    if (sessionEpoch === state.sessionEpoch) {
      setExportBusy(false);
    }
  }
}

function getSelectedImportMode() {
  const selected = importModeInputs.find((input) => input.checked);
  return selected?.value === 'replace' ? 'replace' : 'merge';
}

function updateReplaceWarning() {
  importReplaceWarning.hidden = getSelectedImportMode() !== 'replace';
}

function clearImportError() {
  importError.textContent = '';
  importError.hidden = true;
}

function showImportError(message) {
  importError.textContent = message;
  importError.hidden = false;
  importError.scrollIntoView({ block: 'nearest' });
}

function setImportBusy(isBusy) {
  isImporting = isBusy;
  importSubmit.disabled = isBusy;
  importCancel.disabled = isBusy;
  importDialogClose.disabled = isBusy;
  importFile.disabled = isBusy;
  importModeInputs.forEach((input) => {
    input.disabled = isBusy;
  });

  const label = getButtonLabel(importSubmit);
  label.textContent = isBusy ? 'Mengimpor…' : 'Impor';

  if (isBusy) {
    importDialog.setAttribute('aria-busy', 'true');
  } else {
    importDialog.removeAttribute('aria-busy');
  }
}

function resetImportDialog() {
  importForm.reset();
  importModeInputs.forEach((input) => {
    input.disabled = false;
    input.checked = input.value === 'merge';
  });
  importFile.disabled = false;
  importSubmit.disabled = false;
  importCancel.disabled = false;
  importDialogClose.disabled = false;
  importReplaceWarning.hidden = true;
  clearImportError();
  setImportBusy(false);
}

function openImportDialog() {
  if (importDialog.open || isImporting) return;

  importTrigger =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : importBackupButton;
  focusHeadingOnClose = false;
  resetImportDialog();
  importDialog.showModal();
  importFile.focus();
}

function requestCloseImportDialog() {
  if (isImporting) return;
  if (importDialog.open) {
    importDialog.close();
  }
}

function handleImportDialogClosed() {
  const shouldFocusHeading = focusHeadingOnClose;
  const trigger = importTrigger;

  focusHeadingOnClose = false;
  importTrigger = null;
  resetImportDialog();

  if (shouldFocusHeading) {
    focusItemsHeading();
  } else if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

async function handleImportSubmit(event) {
  event.preventDefault();

  if (isImporting) return;

  clearImportError();
  updateReplaceWarning();

  const file = importFile.files?.[0] ?? null;
  if (!file) {
    showImportError('Pilih file backup JSON terlebih dahulu.');
    importFile.focus();
    return;
  }

  let parsed;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    showImportError('File tidak dapat dibaca atau bukan JSON yang valid.');
    importFile.focus();
    return;
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    !Array.isArray(parsed.items)
  ) {
    showImportError(
      'Format backup tidak valid. File harus berisi objek JSON dengan daftar "items".',
    );
    importFile.focus();
    return;
  }

  const mode = getSelectedImportMode();
  const items = parsed.items;
  const sessionEpoch = state.sessionEpoch;

  setImportBusy(true);

  try {
    const result = await importBackup({ mode, items });
    if (sessionEpoch !== state.sessionEpoch) return;

    const importedCount = Number(result?.imported);
    const imported = Number.isFinite(importedCount)
      ? importedCount
      : items.length;

    focusHeadingOnClose = true;
    importDialog.close();
    showToast(`Berhasil mengimpor ${imported} item.`);
    refreshTagMeta();
    fetchItems();
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;

    showImportError(
      getErrorMessage(error, 'Gagal mengimpor backup. Coba lagi.'),
    );
    setImportBusy(false);
    importSubmit.focus();
  }
}

// Kembalikan dialog & tombol backup ke kondisi awal saat sesi berakhir.
export function resetBackupForSession() {
  isExporting = false;
  isImporting = false;
  importTrigger = null;
  focusHeadingOnClose = false;
  setExportBusy(false);
  resetImportDialog();

  if (importDialog?.open) {
    importDialog.close();
  }
}

export function initBackup() {
  exportBackupButton.addEventListener('click', handleExport);
  importBackupButton.addEventListener('click', openImportDialog);

  importDialogClose.addEventListener('click', requestCloseImportDialog);
  importCancel.addEventListener('click', requestCloseImportDialog);
  importForm.addEventListener('submit', handleImportSubmit);

  importModeInputs.forEach((input) => {
    input.addEventListener('change', updateReplaceWarning);
  });

  importFile.addEventListener('change', () => {
    clearImportError();
  });

  addBackdropClose(importDialog, requestCloseImportDialog);

  importDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(importDialog, event);
  });

  importDialog.addEventListener('cancel', (event) => {
    if (isImporting) {
      event.preventDefault();
    }
  });

  importDialog.addEventListener('close', handleImportDialogClosed);
}
