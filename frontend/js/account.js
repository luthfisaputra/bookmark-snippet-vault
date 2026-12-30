import {
  API_AUTH_URL,
  createInvite,
  fetchInvites,
  revokeInvite,
} from './api.js';
import { getButtonLabel } from './dom.js';
import { state } from './state.js';
import { showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { handleUnauthorized } from './auth.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 10;
const PASSWORD_MAX_LENGTH = 128;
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

let ui = null;
let changePasswordTrigger = null;
let invitesTrigger = null;
let isChangingPassword = false;
let isCreatingInvite = false;
let isLoadingInvites = false;
let busyInviteId = null;
let confirmingInviteId = null;
let currentInvites = [];
let inviteUrlValue = '';
let inviteCopyTimer = null;
const inviteRowErrors = new Map();

function getUi() {
  if (ui) return ui;

  ui = {
    headerMenuButton: document.querySelector('#header-menu-button'),

    accountSummary: document.querySelector('#account-summary'),
    accountDisplayName: document.querySelector('#account-display-name'),
    accountEmail: document.querySelector('#account-email'),

    changePasswordOpen: document.querySelector('#change-password-open'),
    changePasswordDialog: document.querySelector('#change-password-dialog'),
    changePasswordForm: document.querySelector('#change-password-form'),
    changePasswordClose: document.querySelector('#change-password-close'),
    changePasswordCancel: document.querySelector('#change-password-cancel'),
    changePasswordSubmit: document.querySelector('#change-password-submit'),
    changePasswordError: document.querySelector('#change-password-error'),
    currentPassword: document.querySelector('#change-current-password'),
    currentPasswordError: document.querySelector(
      '#change-current-password-error',
    ),
    newPassword: document.querySelector('#change-new-password'),
    newPasswordError: document.querySelector('#change-new-password-error'),
    confirmPassword: document.querySelector('#change-confirm-password'),
    confirmPasswordError: document.querySelector(
      '#change-confirm-password-error',
    ),

    manageInvitesOpen: document.querySelector('#manage-invites-open'),
    invitesDialog: document.querySelector('#invites-dialog'),
    invitesClose: document.querySelector('#invites-close'),
    invitesDone: document.querySelector('#invites-done'),
    inviteCreateForm: document.querySelector('#invite-create-form'),
    inviteEmail: document.querySelector('#invite-email'),
    inviteEmailError: document.querySelector('#invite-email-error'),
    inviteFormError: document.querySelector('#invite-form-error'),
    inviteSubmit: document.querySelector('#invite-submit'),
    inviteResult: document.querySelector('#invite-result'),
    inviteUrl: document.querySelector('#invite-url'),
    inviteCopy: document.querySelector('#invite-copy'),
    invitesListError: document.querySelector('#invites-list-error'),
    invitesEmpty: document.querySelector('#invites-empty'),
    invitesList: document.querySelector('#invites-list'),
  };

  return ui;
}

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
  const { headerMenuButton } = getUi();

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

// ---------------------------------------------------------------------------
// Ganti kata sandi
// ---------------------------------------------------------------------------

function setChangePasswordBusy(isBusy) {
  isChangingPassword = isBusy;
  const elements = getUi();
  const inputs = [
    elements.currentPassword,
    elements.newPassword,
    elements.confirmPassword,
  ];

  inputs.forEach((input) => {
    if (input) input.disabled = isBusy;
  });

  if (elements.changePasswordSubmit) {
    elements.changePasswordSubmit.disabled = isBusy;
    const label = getButtonLabel(elements.changePasswordSubmit);
    label.textContent = isBusy ? 'Menyimpan…' : 'Simpan kata sandi';

    if (isBusy) {
      elements.changePasswordSubmit.setAttribute('aria-busy', 'true');
    } else {
      elements.changePasswordSubmit.removeAttribute('aria-busy');
    }
  }

  if (elements.changePasswordCancel) {
    elements.changePasswordCancel.disabled = isBusy;
  }
  if (elements.changePasswordClose) {
    elements.changePasswordClose.disabled = isBusy;
  }

  if (elements.changePasswordDialog) {
    if (isBusy) {
      elements.changePasswordDialog.setAttribute('aria-busy', 'true');
    } else {
      elements.changePasswordDialog.removeAttribute('aria-busy');
    }
  }
}

function resetChangePasswordForm() {
  const elements = getUi();

  elements.changePasswordForm?.reset();
  clearAlert(elements.changePasswordError);
  clearFieldError(elements.currentPassword, elements.currentPasswordError);
  clearFieldError(elements.newPassword, elements.newPasswordError);
  clearFieldError(elements.confirmPassword, elements.confirmPasswordError);
  setChangePasswordBusy(false);
}

function openChangePasswordDialog() {
  if (!state.user) return;

  const elements = getUi();
  if (elements.changePasswordDialog.open) return;

  changePasswordTrigger = getMenuTrigger(elements.changePasswordOpen);
  resetChangePasswordForm();
  elements.changePasswordDialog.showModal();
  elements.currentPassword.focus();
}

function requestCloseChangePasswordDialog() {
  if (isChangingPassword) return;
  const elements = getUi();
  if (elements.changePasswordDialog.open) {
    elements.changePasswordDialog.close();
  }
}

function handleChangePasswordDialogClosed() {
  const trigger = changePasswordTrigger;
  changePasswordTrigger = null;
  resetChangePasswordForm();

  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

async function requestChangePassword(currentPassword, newPassword) {
  let response;

  try {
    response = await fetch(`${API_AUTH_URL}/change-password`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  } catch {
    throw new TypeError('Network request failed.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const serverMessage =
    payload && typeof payload.error === 'string' ? payload.error.trim() : '';

  if (response.ok) {
    return payload ?? { message: 'Kata sandi berhasil diubah.' };
  }

  if (response.status === 401) {
    // Backend memakai 401 juga untuk kata sandi saat ini yang salah.
    if (serverMessage === 'Kata sandi saat ini salah.') {
      const error = new Error(serverMessage);
      error.status = 401;
      error.field = 'current';
      throw error;
    }

    handleUnauthorized();
    const error = new Error('Sesi Anda berakhir. Silakan masuk kembali.');
    error.status = 401;
    error.sessionEnded = true;
    throw error;
  }

  if (response.status === 429) {
    const error = new Error(RATE_LIMIT_ERROR);
    error.status = 429;
    throw error;
  }

  const fallback =
    response.status === 400
      ? 'Kata sandi baru tidak valid.'
      : 'Gagal mengubah kata sandi. Silakan coba lagi.';
  throw new Error(serverMessage || fallback);
}

function handleChangePasswordSubmit(event) {
  event.preventDefault();
  if (isChangingPassword) return;

  const elements = getUi();
  clearAlert(elements.changePasswordError);

  let firstInvalid = null;
  const current = elements.currentPassword.value;
  const next = elements.newPassword.value;
  const confirmation = elements.confirmPassword.value;

  if (!current) {
    setFieldError(
      elements.currentPassword,
      elements.currentPasswordError,
      'Kata sandi saat ini wajib diisi.',
    );
    firstInvalid = elements.currentPassword;
  } else {
    clearFieldError(elements.currentPassword, elements.currentPasswordError);
  }

  if (!next) {
    setFieldError(
      elements.newPassword,
      elements.newPasswordError,
      'Kata sandi baru wajib diisi.',
    );
    firstInvalid ??= elements.newPassword;
  } else if (next.length < PASSWORD_MIN_LENGTH) {
    setFieldError(
      elements.newPassword,
      elements.newPasswordError,
      `Kata sandi baru minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    );
    firstInvalid ??= elements.newPassword;
  } else if (next.length > PASSWORD_MAX_LENGTH) {
    setFieldError(
      elements.newPassword,
      elements.newPasswordError,
      `Kata sandi baru maksimal ${PASSWORD_MAX_LENGTH} karakter.`,
    );
    firstInvalid ??= elements.newPassword;
  } else if (current && next === current) {
    setFieldError(
      elements.newPassword,
      elements.newPasswordError,
      'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    );
    firstInvalid ??= elements.newPassword;
  } else {
    clearFieldError(elements.newPassword, elements.newPasswordError);
  }

  if (!confirmation) {
    setFieldError(
      elements.confirmPassword,
      elements.confirmPasswordError,
      'Ulangi kata sandi baru.',
    );
    firstInvalid ??= elements.confirmPassword;
  } else if (confirmation !== next) {
    setFieldError(
      elements.confirmPassword,
      elements.confirmPasswordError,
      'Konfirmasi kata sandi tidak cocok.',
    );
    firstInvalid ??= elements.confirmPassword;
  } else {
    clearFieldError(
      elements.confirmPassword,
      elements.confirmPasswordError,
    );
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const sessionEpoch = state.sessionEpoch;
  setChangePasswordBusy(true);

  requestChangePassword(current, next)
    .then(() => {
      if (sessionEpoch !== state.sessionEpoch) return;

      showToast('Kata sandi berhasil diubah.');
      setChangePasswordBusy(false);
      resetChangePasswordForm();

      if (elements.changePasswordDialog.open) {
        elements.changePasswordDialog.close();
      }
    })
    .catch((error) => {
      if (sessionEpoch !== state.sessionEpoch || error?.sessionEnded) return;

      setChangePasswordBusy(false);

      if (error?.field === 'current') {
        setFieldError(
          elements.currentPassword,
          elements.currentPasswordError,
          error.message,
        );
        elements.currentPassword.focus();
        return;
      }

      setAlert(
        elements.changePasswordError,
        getErrorMessage(
          error,
          'Gagal mengubah kata sandi. Silakan coba lagi.',
        ),
      );
    });
}

// ---------------------------------------------------------------------------
// Kelola undangan (admin)
// ---------------------------------------------------------------------------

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

function clearInviteCopyFeedback() {
  if (inviteCopyTimer !== null) {
    window.clearTimeout(inviteCopyTimer);
    inviteCopyTimer = null;
  }

  const elements = getUi();
  const label = getButtonLabel(elements.inviteCopy);
  label.textContent = 'Salin tautan';
  elements.inviteCopy.classList.remove('copied');
}

function showInviteResult(inviteUrl) {
  const elements = getUi();

  inviteUrlValue = inviteUrl;
  elements.inviteUrl.value = inviteUrl;
  elements.inviteResult.hidden = false;
  elements.inviteCopy.disabled = false;
  clearInviteCopyFeedback();
}

function clearInviteResult() {
  const elements = getUi();
  inviteUrlValue = '';
  elements.inviteResult.hidden = true;
  elements.inviteUrl.value = '';
  clearInviteCopyFeedback();
}

async function copyInviteUrl() {
  if (!inviteUrlValue) return;

  const elements = getUi();
  let copied = false;

  try {
    await navigator.clipboard.writeText(inviteUrlValue);
    copied = true;
  } catch {
    const temporaryInput = document.createElement('textarea');
    temporaryInput.value = inviteUrlValue;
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
      'Gagal menyalin tautan undangan. Silakan salin secara manual.',
      'error',
    );
    return;
  }

  const label = getButtonLabel(elements.inviteCopy);
  label.textContent = 'Tersalin';
  elements.inviteCopy.classList.add('copied');
  showToast('Tautan undangan berhasil disalin.');

  window.clearTimeout(inviteCopyTimer);
  inviteCopyTimer = window.setTimeout(() => {
    label.textContent = 'Salin tautan';
    elements.inviteCopy.classList.remove('copied');
    inviteCopyTimer = null;
  }, 1800);
}

function syncInvitesDialogBusy() {
  const elements = getUi();
  const busy = isCreatingInvite || busyInviteId !== null;

  elements.invitesClose.disabled = busy;
  elements.invitesDone.disabled = busy;

  if (busy) {
    elements.invitesDialog.setAttribute('aria-busy', 'true');
  } else {
    elements.invitesDialog.removeAttribute('aria-busy');
  }
}

function setInviteCreateBusy(isBusy) {
  isCreatingInvite = isBusy;
  const elements = getUi();

  elements.inviteEmail.disabled = isBusy;
  elements.inviteSubmit.disabled = isBusy;

  const label = getButtonLabel(elements.inviteSubmit);
  label.textContent = isBusy ? 'Membuat…' : 'Buat undangan';

  if (isBusy) {
    elements.inviteSubmit.setAttribute('aria-busy', 'true');
  } else {
    elements.inviteSubmit.removeAttribute('aria-busy');
  }

  syncInvitesDialogBusy();
}

function findInviteRow(id) {
  const { invitesList } = getUi();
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
      revokeButton.className =
        'btn btn-ghost btn-sm invite-revoke-button';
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
  const elements = getUi();
  elements.invitesList.replaceChildren();

  if (isLoadingInvites && currentInvites.length === 0) {
    elements.invitesEmpty.textContent = 'Memuat undangan…';
    elements.invitesEmpty.hidden = false;
    return;
  }

  if (currentInvites.length === 0) {
    elements.invitesEmpty.textContent =
      'Belum ada undangan. Buat undangan pertama untuk mengundang pengguna baru.';
    elements.invitesEmpty.hidden = false;
    return;
  }

  elements.invitesEmpty.hidden = true;

  const fragment = document.createDocumentFragment();
  currentInvites.forEach((invite) => {
    fragment.append(createInviteRow(invite));
  });
  elements.invitesList.append(fragment);
}

async function loadInvites() {
  const elements = getUi();
  if (!elements.invitesDialog.open) return;

  const sessionEpoch = state.sessionEpoch;
  isLoadingInvites = true;
  confirmingInviteId = null;
  inviteRowErrors.clear();
  clearAlert(elements.invitesListError);
  renderInvitesList();

  try {
    const payload = await fetchInvites();
    if (sessionEpoch !== state.sessionEpoch || !elements.invitesDialog.open) {
      return;
    }

    currentInvites = Array.isArray(payload?.invites) ? payload.invites : [];
    isLoadingInvites = false;
    renderInvitesList();
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch || !elements.invitesDialog.open) {
      return;
    }

    isLoadingInvites = false;
    currentInvites = [];
    renderInvitesList();
    elements.invitesEmpty.hidden = true;

    if (error?.status === 403) {
      elements.manageInvitesOpen.hidden = true;
      setAlert(
        elements.invitesListError,
        'Anda tidak memiliki akses untuk mengelola undangan.',
      );
      return;
    }

    setAlert(
      elements.invitesListError,
      getErrorMessage(
        error,
        'Gagal memuat daftar undangan. Silakan coba lagi.',
      ),
    );
  }
}

function openInvitesDialog() {
  if (state.user?.is_admin !== true) return;

  const elements = getUi();
  if (elements.invitesDialog.open) return;

  invitesTrigger = getMenuTrigger(elements.manageInvitesOpen);
  resetInvitesDialogState();
  elements.invitesDialog.showModal();
  elements.inviteEmail.focus();
  loadInvites();
}

function requestCloseInvitesDialog() {
  if (isCreatingInvite || busyInviteId !== null) return;

  const elements = getUi();
  if (elements.invitesDialog.open) {
    elements.invitesDialog.close();
  }
}

function resetInvitesDialogState() {
  const elements = getUi();

  isCreatingInvite = false;
  isLoadingInvites = false;
  busyInviteId = null;
  confirmingInviteId = null;
  currentInvites = [];
  inviteRowErrors.clear();

  elements.inviteCreateForm?.reset();
  clearFieldError(elements.inviteEmail, elements.inviteEmailError);
  clearAlert(elements.inviteFormError);
  clearAlert(elements.invitesListError);

  elements.inviteEmail.disabled = false;
  elements.inviteSubmit.disabled = false;
  elements.inviteSubmit.removeAttribute('aria-busy');
  getButtonLabel(elements.inviteSubmit).textContent = 'Buat undangan';

  clearInviteResult();
  elements.invitesList.replaceChildren();
  elements.invitesEmpty.textContent = '';
  elements.invitesEmpty.hidden = true;

  elements.invitesClose.disabled = false;
  elements.invitesDone.disabled = false;
  elements.invitesDialog.removeAttribute('aria-busy');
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

  const elements = getUi();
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

    if (sessionEpoch !== state.sessionEpoch || !elements.invitesDialog.open) {
      return;
    }

    if (!focusInviteRowAction(id, 'revoke')) {
      elements.invitesClose.focus();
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

  const elements = getUi();
  clearAlert(elements.inviteFormError);
  clearFieldError(elements.inviteEmail, elements.inviteEmailError);

  const email = elements.inviteEmail.value.trim();
  if (email && !EMAIL_PATTERN.test(email)) {
    setFieldError(
      elements.inviteEmail,
      elements.inviteEmailError,
      'Format email tidak valid.',
    );
    elements.inviteEmail.focus();
    return;
  }

  const sessionEpoch = state.sessionEpoch;
  setInviteCreateBusy(true);

  createInvite(email)
    .then(async (payload) => {
      if (sessionEpoch !== state.sessionEpoch) return;

      const inviteUrl =
        typeof payload?.inviteUrl === 'string' ? payload.inviteUrl.trim() : '';
      if (!inviteUrl) {
        throw new Error('Tautan undangan tidak tersedia.');
      }

      elements.inviteCreateForm.reset();
      clearFieldError(elements.inviteEmail, elements.inviteEmailError);
      showInviteResult(inviteUrl);
      showToast('Undangan berhasil dibuat.');
      setInviteCreateBusy(false);

      await loadInvites();
      if (sessionEpoch !== state.sessionEpoch || !elements.invitesDialog.open) {
        return;
      }

      elements.inviteUrl.focus();
      elements.inviteUrl.select();
    })
    .catch((error) => {
      if (sessionEpoch !== state.sessionEpoch) return;

      setInviteCreateBusy(false);
      if (error?.status === 403) {
        elements.manageInvitesOpen.hidden = true;
      }
      setAlert(
        elements.inviteFormError,
        getErrorMessage(
          error,
          'Gagal membuat undangan. Silakan coba lagi.',
        ),
      );
    });
}

// ---------------------------------------------------------------------------
// Sinkronisasi akun & pembersihan sesi
// ---------------------------------------------------------------------------

export function syncAccountForUser(user) {
  const elements = getUi();
  const activeUser = user && typeof user === 'object' ? user : null;

  if (!activeUser) {
    elements.accountSummary.hidden = true;
    elements.accountDisplayName.textContent = '';
    elements.accountEmail.textContent = '';
    elements.accountEmail.hidden = true;
    elements.manageInvitesOpen.hidden = true;
    return;
  }

  const displayName =
    typeof activeUser.display_name === 'string' &&
    activeUser.display_name.trim()
      ? activeUser.display_name.trim()
      : 'Pengguna';
  const email =
    typeof activeUser.email === 'string' ? activeUser.email.trim() : '';

  elements.accountSummary.hidden = false;
  elements.accountDisplayName.textContent = displayName;
  elements.accountEmail.textContent = email;
  elements.accountEmail.hidden = !email;

  const isAdmin = activeUser.is_admin === true;
  elements.manageInvitesOpen.hidden = !isAdmin;

  if (!isAdmin && elements.invitesDialog.open) {
    elements.invitesDialog.close();
  }
}

export function resetAccountForSession() {
  const elements = getUi();

  changePasswordTrigger = null;
  invitesTrigger = null;

  if (elements.changePasswordDialog?.open) {
    elements.changePasswordDialog.close();
  }
  if (elements.invitesDialog?.open) {
    elements.invitesDialog.close();
  }

  resetChangePasswordForm();
  resetInvitesDialogState();
  syncAccountForUser(null);
}

export function initAccount() {
  const elements = getUi();

  elements.changePasswordOpen.addEventListener(
    'click',
    openChangePasswordDialog,
  );
  elements.manageInvitesOpen.addEventListener('click', openInvitesDialog);

  elements.changePasswordForm.addEventListener(
    'submit',
    handleChangePasswordSubmit,
  );
  elements.changePasswordClose.addEventListener(
    'click',
    requestCloseChangePasswordDialog,
  );
  elements.changePasswordCancel.addEventListener(
    'click',
    requestCloseChangePasswordDialog,
  );

  [
    [elements.currentPassword, elements.currentPasswordError],
    [elements.newPassword, elements.newPasswordError],
    [elements.confirmPassword, elements.confirmPasswordError],
  ].forEach(([input, errorElement]) => {
    input.addEventListener('input', () => {
      clearFieldError(input, errorElement);
      clearAlert(elements.changePasswordError);
    });
  });

  addBackdropClose(
    elements.changePasswordDialog,
    requestCloseChangePasswordDialog,
  );
  elements.changePasswordDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(elements.changePasswordDialog, event);
  });
  elements.changePasswordDialog.addEventListener('cancel', (event) => {
    if (isChangingPassword) {
      event.preventDefault();
    }
  });
  elements.changePasswordDialog.addEventListener(
    'close',
    handleChangePasswordDialogClosed,
  );

  elements.inviteCreateForm.addEventListener('submit', handleInviteSubmit);
  elements.inviteEmail.addEventListener('input', () => {
    clearFieldError(elements.inviteEmail, elements.inviteEmailError);
    clearAlert(elements.inviteFormError);
  });
  elements.inviteCopy.addEventListener('click', copyInviteUrl);
  elements.inviteUrl.addEventListener('focus', () => {
    elements.inviteUrl.select();
  });

  elements.invitesClose.addEventListener(
    'click',
    requestCloseInvitesDialog,
  );
  elements.invitesDone.addEventListener('click', requestCloseInvitesDialog);

  addBackdropClose(elements.invitesDialog, requestCloseInvitesDialog);
  elements.invitesDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(elements.invitesDialog, event);
  });
  elements.invitesDialog.addEventListener('cancel', (event) => {
    if (isCreatingInvite || busyInviteId !== null) {
      event.preventDefault();
    }
  });
  elements.invitesDialog.addEventListener(
    'close',
    handleInvitesDialogClosed,
  );

  syncAccountForUser(state.user);
}
