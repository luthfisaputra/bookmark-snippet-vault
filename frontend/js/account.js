import { API_AUTH_URL } from './api.js';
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

let ui = null;
let changePasswordTrigger = null;
let isChangingPassword = false;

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
}

export function resetAccountForSession() {
  const elements = getUi();

  changePasswordTrigger = null;

  if (elements.changePasswordDialog?.open) {
    elements.changePasswordDialog.close();
  }

  resetChangePasswordForm();
  syncAccountForUser(null);
}

export function initAccount() {
  const elements = getUi();

  elements.changePasswordOpen.addEventListener(
    'click',
    openChangePasswordDialog,
  );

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

  syncAccountForUser(state.user);
}
