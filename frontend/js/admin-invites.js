import {
  getButtonLabel,
  headerMenuButton,
  inviteCopy,
  inviteCreateForm,
  inviteEmail,
  inviteEmailError,
  inviteFormError,
  inviteResult,
  inviteSubmit,
  inviteUrl,
  invitesClose,
  invitesDialog,
  invitesDone,
  invitesEmpty,
  invitesList,
  invitesListError,
  manageInvitesOpen,
} from './dom.js';
import { createInvite, fetchInvites, revokeInvite } from './api.js';
import { state } from './state.js';
import { copyText, showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NETWORK_ERROR_MESSAGE =
  'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.';
const RATE_LIMIT_ERROR =
  'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';

const INVITE_STATUS_LABELS = {
  pending: 'Menunggu',
  used: 'Terpakai',
  expired: 'Kedaluwarsa',
  revoked: 'Dicabut',
};

let invitesTrigger = null;
let isCreatingInvite = false;
let isLoadingInvites = false;
let busyInviteId = null;
let confirmingInviteId = null;
let currentInvites = [];
let inviteUrlValue = '';
const inviteRowErrors = new Map();

function getErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return NETWORK_ERROR_MESSAGE;
  }
  if (error && error.status === 429) {
    return RATE_LIMIT_ERROR;
  }
  if (error && typeof error.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

function setAlert(element, message) {
  if (!element) return;

  const text = typeof message === 'string' ? message.trim() : '';
  element.textContent = text;
  element.hidden = !text;
}

function clearAlert(element) {
  if (!element) return;
  element.textContent = '';
  element.hidden = true;
}

function setFieldError(input, errorElement, message) {
  if (!input || !errorElement) return;

  const text = typeof message === 'string' ? message.trim() : '';
  errorElement.textContent = text;
  errorElement.hidden = !text;

  if (text) {
    input.setAttribute('aria-invalid', 'true');
  } else {
    input.removeAttribute('aria-invalid');
  }
}

function clearFieldError(input, errorElement) {
  setFieldError(input, errorElement, '');
}

function getMenuTrigger(fallbackButton) {
  if (
    headerMenuButton instanceof HTMLElement &&
    headerMenuButton.getClientRects().length > 0
  ) {
    return headerMenuButton;
  }

  if (
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
  ) {
    return document.activeElement;
  }

  return fallbackButton instanceof HTMLElement ? fallbackButton : null;
}

function formatInviteDate(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString('id-ID');
  }
}

function showInviteResult(url) {
  inviteUrlValue = url;
  inviteUrl.value = url;
  inviteResult.hidden = false;
  inviteCopy.disabled = false;
  const label = getButtonLabel(inviteCopy);
  label.textContent = 'Salin tautan';
  inviteCopy.classList.remove('copied');
}

function clearInviteResult() {
  inviteUrlValue = '';
  inviteResult.hidden = true;
  inviteUrl.value = '';
  const label = getButtonLabel(inviteCopy);
  label.textContent = 'Salin tautan';
  inviteCopy.classList.remove('copied');
}

async function copyInviteUrl() {
  if (!inviteUrlValue) return;

  await copyText(inviteUrlValue, inviteCopy, {
    copiedLabel: 'Tersalin',
    restoredLabel: 'Salin tautan',
    successMessage: 'Tautan undangan berhasil disalin.',
    errorMessage:
      'Gagal menyalin tautan undangan. Silakan salin secara manual.',
  });
}

function syncInvitesDialogBusy() {
  const busy = isCreatingInvite || busyInviteId !== null;

  invitesClose.disabled = busy;
  invitesDone.disabled = busy;

  if (busy) {
    invitesDialog.setAttribute('aria-busy', 'true');
  } else {
    invitesDialog.removeAttribute('aria-busy');
  }
}

function setInviteCreateBusy(isBusy) {
  isCreatingInvite = isBusy;

  inviteEmail.disabled = isBusy;
  inviteSubmit.disabled = isBusy;

  const label = getButtonLabel(inviteSubmit);
  label.textContent = isBusy ? 'Membuat…' : 'Buat undangan';

  if (isBusy) {
    inviteSubmit.setAttribute('aria-busy', 'true');
  } else {
    inviteSubmit.removeAttribute('aria-busy');
  }

  syncInvitesDialogBusy();
}

function findInviteRow(id) {
  return (
    Array.from(invitesList.children).find(
      (row) => row.dataset.inviteId === id,
    ) ?? null
  );
}

function focusInviteRowAction(id, action) {
  const row = findInviteRow(id);
  const button = row?.querySelector(`[data-invite-action="${action}"]`);

  if (button instanceof HTMLElement && !button.disabled) {
    button.focus();
    return true;
  }

  return false;
}

function createInviteConfirmBlock(id, isBusy) {
  const wrapper = document.createElement('div');
  wrapper.className = 'invite-confirm';

  const message = document.createElement('p');
  message.className = 'invite-confirm-text';
  message.textContent =
    'Cabut undangan ini? Tautan undangan tidak dapat dipakai lagi.';

  const actions = document.createElement('div');
  actions.className = 'invite-confirm-actions';

  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'btn btn-danger btn-sm';
  confirmButton.dataset.inviteAction = 'confirm-revoke';
  confirmButton.disabled = isBusy;
  confirmButton.textContent = isBusy ? 'Mencabut…' : 'Ya, cabut';
  confirmButton.addEventListener('click', () => {
    confirmRevokeInvite(id);
  });

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'btn btn-secondary btn-sm';
  cancelButton.dataset.inviteAction = 'cancel-revoke';
  cancelButton.disabled = isBusy;
  cancelButton.textContent = 'Batal';
  cancelButton.addEventListener('click', () => {
    cancelRevokeConfirm(id);
  });

  actions.append(confirmButton, cancelButton);
  wrapper.append(message, actions);
  return wrapper;
}

function createInviteRow(invite) {
  const id = String(invite.id);
  const status =
    typeof invite.status === 'string' ? invite.status : 'unknown';
  const statusLabel = INVITE_STATUS_LABELS[status] ?? 'Tidak diketahui';
  const emailLabel =
    typeof invite.email === 'string' && invite.email.trim()
      ? invite.email.trim()
      : 'Tanpa email';
  const isBusy = busyInviteId === id;

  const item = document.createElement('li');
  item.className = 'invite-item';
  item.dataset.inviteId = id;

  if (isBusy) {
    item.setAttribute('aria-busy', 'true');
  }

  const main = document.createElement('div');
  main.className = 'invite-item-main';

  const email = document.createElement('span');
  email.className = 'invite-email';
  email.textContent = emailLabel;

  const hasKnownStatus = Object.prototype.hasOwnProperty.call(
    INVITE_STATUS_LABELS,
    status,
  );
  const statusElement = document.createElement('span');
  statusElement.className = `invite-status invite-status--${
    hasKnownStatus ? status : 'unknown'
  }`;
  statusElement.textContent = statusLabel;

  main.append(email, statusElement);
  item.append(main);

  const meta = document.createElement('div');
  meta.className = 'invite-meta';

  if (invite.expires_at) {
    const expires = document.createElement('span');
    const formatted = formatInviteDate(invite.expires_at);
    expires.textContent = `Kedaluwarsa: ${formatted || invite.expires_at}`;
    meta.append(expires);
  }

  if (invite.created_at) {
    const created = document.createElement('span');
    const formatted = formatInviteDate(invite.created_at);
    created.textContent = `Dibuat: ${formatted || invite.created_at}`;
    meta.append(created);
  }

  if (meta.childElementCount > 0) {
    item.append(meta);
  }

  if (status === 'pending') {
    if (confirmingInviteId === id) {
      item.append(createInviteConfirmBlock(id, isBusy));
    } else {
      const actions = document.createElement('div');
      actions.className = 'invite-actions';

      const revokeButton = document.createElement('button');
      revokeButton.type = 'button';
      revokeButton.className = 'btn btn-ghost btn-sm invite-revoke-button';
      revokeButton.dataset.inviteAction = 'revoke';
      revokeButton.disabled = isBusy;
      revokeButton.setAttribute(
        'aria-label',
        `Cabut undangan untuk ${emailLabel}`,
      );
      revokeButton.textContent = 'Cabut';
      revokeButton.addEventListener('click', () => {
        startRevokeConfirm(id);
      });

      actions.append(revokeButton);
      item.append(actions);
    }
  }

  const rowError = inviteRowErrors.get(id);
  if (rowError) {
    const errorElement = document.createElement('p');
    errorElement.className = 'field-error';
    errorElement.setAttribute('role', 'alert');
    errorElement.textContent = rowError;
    item.append(errorElement);
  }

  return item;
}

function renderInvitesList() {
  invitesList.replaceChildren();

  if (isLoadingInvites && currentInvites.length === 0) {
    invitesEmpty.textContent = 'Memuat undangan…';
    invitesEmpty.hidden = false;
    return;
  }

  if (currentInvites.length === 0) {
    invitesEmpty.textContent =
      'Belum ada undangan. Buat undangan pertama untuk mengundang pengguna baru.';
    invitesEmpty.hidden = false;
    return;
  }

  invitesEmpty.hidden = true;

  const fragment = document.createDocumentFragment();
  currentInvites.forEach((invite) => {
    fragment.append(createInviteRow(invite));
  });
  invitesList.append(fragment);
}

async function loadInvites() {
  if (!invitesDialog.open) return;

  const sessionEpoch = state.sessionEpoch;
  isLoadingInvites = true;
  confirmingInviteId = null;
  inviteRowErrors.clear();
  clearAlert(invitesListError);
  renderInvitesList();

  try {
    const payload = await fetchInvites();
    if (sessionEpoch !== state.sessionEpoch || !invitesDialog.open) {
      return;
    }

    currentInvites = Array.isArray(payload?.invites) ? payload.invites : [];
    isLoadingInvites = false;
    renderInvitesList();
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch || !invitesDialog.open) {
      return;
    }

    isLoadingInvites = false;
    currentInvites = [];
    renderInvitesList();
    invitesEmpty.hidden = true;

    if (error?.status === 403) {
      manageInvitesOpen.hidden = true;
      setAlert(
        invitesListError,
        'Anda tidak memiliki akses untuk mengelola undangan.',
      );
      return;
    }

    setAlert(
      invitesListError,
      getErrorMessage(
        error,
        'Gagal memuat daftar undangan. Silakan coba lagi.',
      ),
    );
  }
}

function resetInvitesDialogState() {
  isCreatingInvite = false;
  isLoadingInvites = false;
  busyInviteId = null;
  confirmingInviteId = null;
  currentInvites = [];
  inviteRowErrors.clear();

  inviteCreateForm?.reset();
  clearFieldError(inviteEmail, inviteEmailError);
  clearAlert(inviteFormError);
  clearAlert(invitesListError);

  inviteEmail.disabled = false;
  inviteSubmit.disabled = false;
  inviteSubmit.removeAttribute('aria-busy');
  getButtonLabel(inviteSubmit).textContent = 'Buat undangan';

  clearInviteResult();
  invitesList.replaceChildren();
  invitesEmpty.textContent = '';
  invitesEmpty.hidden = true;

  invitesClose.disabled = false;
  invitesDone.disabled = false;
  invitesDialog.removeAttribute('aria-busy');
}

function openInvitesDialog() {
  if (state.user?.is_admin !== true) return;
  if (invitesDialog.open) return;

  invitesTrigger = getMenuTrigger(manageInvitesOpen);
  resetInvitesDialogState();
  invitesDialog.showModal();
  inviteEmail.focus();
  loadInvites();
}

function requestCloseInvitesDialog() {
  if (isCreatingInvite || busyInviteId !== null) return;
  if (invitesDialog.open) {
    invitesDialog.close();
  }
}

function handleInvitesDialogClosed() {
  const trigger = invitesTrigger;
  invitesTrigger = null;
  resetInvitesDialogState();

  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

function startRevokeConfirm(id) {
  if (busyInviteId !== null) return;

  confirmingInviteId = id;
  inviteRowErrors.delete(id);
  renderInvitesList();
  focusInviteRowAction(id, 'confirm-revoke');
}

function cancelRevokeConfirm(id) {
  if (busyInviteId !== null) return;

  confirmingInviteId = null;
  inviteRowErrors.delete(id);
  renderInvitesList();
  focusInviteRowAction(id, 'revoke');
}

async function confirmRevokeInvite(id) {
  if (busyInviteId !== null) return;

  const sessionEpoch = state.sessionEpoch;

  busyInviteId = id;
  inviteRowErrors.delete(id);
  syncInvitesDialogBusy();
  renderInvitesList();

  try {
    await revokeInvite(id);
    if (sessionEpoch !== state.sessionEpoch) return;

    busyInviteId = null;
    confirmingInviteId = null;
    syncInvitesDialogBusy();
    showToast('Undangan berhasil dicabut.');
    await loadInvites();

    if (sessionEpoch !== state.sessionEpoch || !invitesDialog.open) {
      return;
    }

    if (!focusInviteRowAction(id, 'revoke')) {
      invitesClose.focus();
    }
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;

    busyInviteId = null;
    syncInvitesDialogBusy();

    const message = getErrorMessage(
      error,
      'Gagal mencabut undangan. Silakan coba lagi.',
    );
    inviteRowErrors.set(id, message);
    renderInvitesList();
    showToast(message, 'error');
    focusInviteRowAction(id, 'confirm-revoke');
  }
}

function handleInviteSubmit(event) {
  event.preventDefault();
  if (isCreatingInvite) return;

  clearAlert(inviteFormError);
  clearFieldError(inviteEmail, inviteEmailError);

  const email = inviteEmail.value.trim();
  if (email && !EMAIL_PATTERN.test(email)) {
    setFieldError(inviteEmail, inviteEmailError, 'Format email tidak valid.');
    inviteEmail.focus();
    return;
  }

  const sessionEpoch = state.sessionEpoch;
  setInviteCreateBusy(true);

  createInvite(email)
    .then(async (payload) => {
      if (sessionEpoch !== state.sessionEpoch) return;

      const createdUrl =
        typeof payload?.inviteUrl === 'string' ? payload.inviteUrl.trim() : '';
      if (!createdUrl) {
        throw new Error('Tautan undangan tidak tersedia.');
      }

      inviteCreateForm.reset();
      clearFieldError(inviteEmail, inviteEmailError);
      showInviteResult(createdUrl);
      showToast('Undangan berhasil dibuat.');
      setInviteCreateBusy(false);

      await loadInvites();
      if (sessionEpoch !== state.sessionEpoch || !invitesDialog.open) {
        return;
      }

      inviteUrl.focus();
      inviteUrl.select();
    })
    .catch((error) => {
      if (sessionEpoch !== state.sessionEpoch) return;

      setInviteCreateBusy(false);
      if (error?.status === 403) {
        manageInvitesOpen.hidden = true;
      }
      setAlert(
        inviteFormError,
        getErrorMessage(error, 'Gagal membuat undangan. Silakan coba lagi.'),
      );
    });
}

export function syncAdminInvitesForUser(user) {
  const activeUser = user && typeof user === 'object' ? user : null;
  const isAdmin = activeUser?.is_admin === true;

  manageInvitesOpen.hidden = !isAdmin;

  if (!isAdmin && invitesDialog.open) {
    invitesDialog.close();
  }
}

export function resetAdminInvitesForSession() {
  invitesTrigger = null;

  if (invitesDialog?.open) {
    invitesDialog.close();
  }

  resetInvitesDialogState();
  syncAdminInvitesForUser(null);
}

export function initAdminInvites() {
  manageInvitesOpen.addEventListener('click', openInvitesDialog);

  inviteCreateForm.addEventListener('submit', handleInviteSubmit);
  inviteEmail.addEventListener('input', () => {
    clearFieldError(inviteEmail, inviteEmailError);
    clearAlert(inviteFormError);
  });
  inviteCopy.addEventListener('click', copyInviteUrl);
  inviteUrl.addEventListener('focus', () => {
    inviteUrl.select();
  });

  invitesClose.addEventListener('click', requestCloseInvitesDialog);
  invitesDone.addEventListener('click', requestCloseInvitesDialog);

  addBackdropClose(invitesDialog, requestCloseInvitesDialog);
  invitesDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(invitesDialog, event);
  });
  invitesDialog.addEventListener('cancel', (event) => {
    if (isCreatingInvite || busyInviteId !== null) {
      event.preventDefault();
    }
  });
  invitesDialog.addEventListener('close', handleInvitesDialogClosed);

  syncAdminInvitesForUser(state.user);
}
