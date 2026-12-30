import {
  fetchMe,
  forgotPassword,
  login,
  register,
  resendVerification,
  resetPassword,
  setOnUnauthorized,
  verifyEmail,
} from './api.js';

const SENSITIVE_PARAMS = ['invite', 'verify', 'reset'];
const MAX_NEXT_PATH_LENGTH = 2048;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 10;
const PASSWORD_MAX_LENGTH = 128;
const SESSION_EXPIRED_MESSAGE =
  'Sesi Anda berakhir. Silakan masuk kembali.';
const NETWORK_ERROR_MESSAGE =
  'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.';
const OFFLINE_ERROR_MESSAGE =
  'Anda sedang offline. Sambungkan ke internet untuk memeriksa sesi, masuk, dan memuat data Anda.';
const GENERIC_RESEND_MESSAGE =
  'Jika akun dapat diverifikasi, tautan verifikasi akan dikirim.';
const GENERIC_FORGOT_MESSAGE =
  'Jika email terdaftar, instruksi untuk mengatur ulang kata sandi akan dikirim.';

const VIEW_META = {
  login: {
    heading: 'Masuk ke arsip Anda',
    subtitle:
      'Gunakan akun yang sudah diundang untuk membuka bookmark dan snippet Anda.',
  },
  register: {
    heading: 'Daftar via undangan',
    subtitle: 'Buat akun menggunakan kode undangan dari admin Vault.',
  },
  forgot: {
    heading: 'Lupa kata sandi',
    subtitle:
      'Masukkan email akun Anda untuk menerima tautan pengaturan ulang kata sandi.',
  },
  reset: {
    heading: 'Atur ulang kata sandi',
    subtitle: 'Buat kata sandi baru untuk akun Anda.',
  },
  verify: {
    heading: 'Verifikasi email',
    subtitle: 'Selesaikan verifikasi agar Anda dapat masuk ke Vault.',
  },
};

let els = null;
let eventsBound = false;
let callbacks = {
  onAuthenticated: null,
  onUnauthenticated: null,
};
let currentView = 'login';
let pendingResetToken = '';
let pendingNextPath = '';
let currentUser = null;
let bootSequence = 0;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return false;
  }

  const [localPart, ...domainParts] = email.split('@');
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domainParts.length !== 1 ||
    !domainParts[0]
  ) {
    return false;
  }

  return domainParts[0]
    .split('.')
    .every(
      (label) =>
        label.length > 0 &&
        label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
    );
}

function getErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return OFFLINE_ERROR_MESSAGE;
    }
    return NETWORK_ERROR_MESSAGE;
  }
  if (error && error.status === 429) {
    return 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';
  }
  if (error && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

function getElements() {
  if (els) return els;

  els = {
    authGate: document.querySelector('#auth-gate'),
    loading: document.querySelector('#auth-loading'),
    loadError: document.querySelector('#auth-load-error'),
    loadErrorText: document.querySelector('#auth-load-error-text'),
    retry: document.querySelector('#auth-retry'),
    panel: document.querySelector('#auth-panel'),
    heading: document.querySelector('#auth-heading'),
    subtitle: document.querySelector('#auth-subtitle'),
    modeTabs: document.querySelector('#auth-mode-tabs'),
    modeTabButtons: Array.from(
      document.querySelectorAll('[data-auth-mode]'),
    ),
    views: Array.from(document.querySelectorAll('[data-auth-view]')),

    loginForm: document.querySelector('#auth-login-form'),
    loginEmail: document.querySelector('#auth-login-email'),
    loginEmailError: document.querySelector('#auth-login-email-error'),
    loginPassword: document.querySelector('#auth-login-password'),
    loginPasswordError: document.querySelector('#auth-login-password-error'),
    loginError: document.querySelector('#auth-login-error'),
    loginSubmit: document.querySelector('#auth-login-submit'),
    openForgot: document.querySelector('#auth-open-forgot'),
    openRegister: document.querySelector('#auth-open-register'),
    loginResendWrap: document.querySelector('#auth-login-resend-wrap'),
    openVerify: document.querySelector('#auth-open-verify'),

    registerForm: document.querySelector('#auth-register-form'),
    registerName: document.querySelector('#auth-register-name'),
    registerNameError: document.querySelector('#auth-register-name-error'),
    registerEmail: document.querySelector('#auth-register-email'),
    registerEmailError: document.querySelector('#auth-register-email-error'),
    registerPassword: document.querySelector('#auth-register-password'),
    registerPasswordError: document.querySelector(
      '#auth-register-password-error',
    ),
    registerConfirm: document.querySelector('#auth-register-confirm'),
    registerConfirmError: document.querySelector(
      '#auth-register-confirm-error',
    ),
    registerInvite: document.querySelector('#auth-register-invite'),
    registerInviteError: document.querySelector(
      '#auth-register-invite-error',
    ),
    registerError: document.querySelector('#auth-register-error'),
    registerSubmit: document.querySelector('#auth-register-submit'),
    openLogin: document.querySelector('#auth-open-login'),

    forgotForm: document.querySelector('#auth-forgot-form'),
    forgotEmail: document.querySelector('#auth-forgot-email'),
    forgotEmailError: document.querySelector('#auth-forgot-email-error'),
    forgotError: document.querySelector('#auth-forgot-error'),
    forgotSuccess: document.querySelector('#auth-forgot-success'),
    forgotSubmit: document.querySelector('#auth-forgot-submit'),
    forgotBack: document.querySelector('#auth-forgot-back'),

    resetForm: document.querySelector('#auth-reset-form'),
    resetPassword: document.querySelector('#auth-reset-password'),
    resetPasswordError: document.querySelector('#auth-reset-password-error'),
    resetConfirm: document.querySelector('#auth-reset-confirm'),
    resetConfirmError: document.querySelector('#auth-reset-confirm-error'),
    resetError: document.querySelector('#auth-reset-error'),
    resetSuccess: document.querySelector('#auth-reset-success'),
    resetSubmit: document.querySelector('#auth-reset-submit'),
    resetInvalid: document.querySelector('#auth-reset-invalid'),
    resetRequestNew: document.querySelector('#auth-reset-request-new'),
    resetLogin: document.querySelector('#auth-reset-login'),
    resetBack: document.querySelector('#auth-reset-back'),

    verifyStatus: document.querySelector('#auth-verify-status'),
    verifyStatusText: document.querySelector('#auth-verify-status-text'),
    verifyLogin: document.querySelector('#auth-verify-login'),
    verifyBack: document.querySelector('#auth-verify-back'),
    resendForm: document.querySelector('#auth-resend-form'),
    resendEmail: document.querySelector('#auth-resend-email'),
    resendEmailError: document.querySelector('#auth-resend-email-error'),
    resendMessage: document.querySelector('#auth-resend-message'),
    resendSubmit: document.querySelector('#auth-resend-submit'),
  };

  return els;
}

function setAlert(element, message, variant = 'error') {
  if (!element) return;

  const text = typeof message === 'string' ? message.trim() : '';
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('auth-alert--error', variant === 'error');
  element.classList.toggle('auth-alert--success', variant === 'success');
  element.setAttribute('role', variant === 'error' ? 'alert' : 'status');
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

function clearFormFieldErrors(fields) {
  for (const [input, errorElement] of fields) {
    clearFieldError(input, errorElement);
  }
}

function setFormBusy(form, submitButton, busy, busyLabel = 'Memproses…') {
  if (!form || !submitButton) return;

  const label = submitButton.querySelector('.btn-label') ?? submitButton;

  if (busy) {
    if (!submitButton.dataset.idleLabel) {
      submitButton.dataset.idleLabel = label.textContent;
    }
    label.textContent = busyLabel;
    submitButton.setAttribute('aria-busy', 'true');
    form.setAttribute('aria-busy', 'true');
  } else {
    if (submitButton.dataset.idleLabel) {
      label.textContent = submitButton.dataset.idleLabel;
    }
    submitButton.removeAttribute('aria-busy');
    form.removeAttribute('aria-busy');
  }

  submitButton.disabled = busy;
  form.querySelectorAll('input').forEach((input) => {
    input.disabled = busy;
  });
}

function validateEmailField(input, errorElement, { emptyMessage } = {}) {
  const value = normalizeEmail(input.value);

  if (!value) {
    setFieldError(
      input,
      errorElement,
      emptyMessage ?? 'Email wajib diisi.',
    );
    return { valid: false, value };
  }

  if (!isValidEmail(value)) {
    setFieldError(input, errorElement, 'Format email tidak valid.');
    return { valid: false, value };
  }

  clearFieldError(input, errorElement);
  return { valid: true, value };
}

function validateNewPassword(
  passwordInput,
  passwordError,
  confirmInput,
  confirmError,
) {
  const password = passwordInput.value;
  const confirmation = confirmInput.value;
  let firstInvalid = null;

  if (!password) {
    setFieldError(passwordInput, passwordError, 'Kata sandi wajib diisi.');
    firstInvalid = passwordInput;
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    setFieldError(
      passwordInput,
      passwordError,
      `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    );
    firstInvalid = passwordInput;
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    setFieldError(
      passwordInput,
      passwordError,
      `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`,
    );
    firstInvalid = passwordInput;
  } else {
    clearFieldError(passwordInput, passwordError);
  }

  if (!confirmation) {
    setFieldError(confirmInput, confirmError, 'Ulangi kata sandi.');
    firstInvalid ??= confirmInput;
  } else if (confirmation !== password) {
    setFieldError(
      confirmInput,
      confirmError,
      'Konfirmasi kata sandi tidak cocok.',
    );
    firstInvalid ??= confirmInput;
  } else {
    clearFieldError(confirmInput, confirmError);
  }

  return { valid: !firstInvalid, firstInvalid, password };
}

function bindInputClear(input, errorElement, formAlert) {
  if (!input) return;

  input.addEventListener('input', () => {
    clearFieldError(input, errorElement);
    if (formAlert) {
      clearAlert(formAlert);
    }
  });
}

function clearAllAuthAlerts() {
  const elements = getElements();
  [
    elements.loginError,
    elements.registerError,
    elements.forgotError,
    elements.forgotSuccess,
    elements.resetError,
    elements.resetSuccess,
    elements.resendMessage,
  ].forEach(clearAlert);
}

function showLoading() {
  const elements = getElements();
  elements.panel.hidden = true;
  elements.loadError.hidden = true;
  elements.loading.hidden = false;
}

function showLoadError(message) {
  const elements = getElements();
  elements.loading.hidden = true;
  elements.panel.hidden = true;
  elements.loadErrorText.textContent =
    message ||
    'Tidak dapat memeriksa sesi. Periksa koneksi Anda lalu coba lagi.';
  elements.loadError.hidden = false;
}

function setView(view, { focus = true } = {}) {
  const elements = getElements();
  const nextView = VIEW_META[view] ? view : 'login';
  const meta = VIEW_META[nextView];
  currentView = nextView;

  elements.loading.hidden = true;
  elements.loadError.hidden = true;
  elements.panel.hidden = false;
  elements.heading.textContent = meta.heading;
  elements.subtitle.textContent = meta.subtitle;

  elements.views.forEach((section) => {
    section.hidden = section.dataset.authView !== nextView;
  });

  const showTabs = nextView === 'login' || nextView === 'register';
  elements.modeTabs.hidden = !showTabs;

  elements.modeTabButtons.forEach((button) => {
    const active = button.dataset.authMode === nextView;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (focus) {
    elements.heading.focus({ preventScroll: true });
  }
}

function resetVerifyStatus() {
  const elements = getElements();
  elements.verifyStatus.hidden = true;
  elements.verifyStatus.className = 'auth-status';
  elements.verifyStatusText.textContent = '';
  elements.verifyLogin.hidden = true;
}

function showVerifyStatus(state, message) {
  const elements = getElements();
  elements.verifyStatus.hidden = false;
  elements.verifyStatus.className = `auth-status auth-status--${state}`;
  elements.verifyStatus.setAttribute(
    'role',
    state === 'error' ? 'alert' : 'status',
  );
  elements.verifyStatus.setAttribute(
    'aria-live',
    state === 'error' ? 'assertive' : 'polite',
  );
  elements.verifyStatusText.textContent = message;
}

function showVerifyView({ status = null, message = '' } = {}) {
  const elements = getElements();
  setView('verify');
  clearAlert(elements.resendMessage);
  clearFieldError(elements.resendEmail, elements.resendEmailError);

  if (status && message) {
    showVerifyStatus(status, message);
    elements.verifyLogin.hidden = status !== 'success';
  } else {
    resetVerifyStatus();
  }
}

function showResetView(token) {
  const elements = getElements();
  pendingResetToken = typeof token === 'string' ? token.trim() : '';
  setView('reset');
  clearAlert(elements.resetError);
  clearAlert(elements.resetSuccess);
  clearFormFieldErrors([
    [elements.resetPassword, elements.resetPasswordError],
    [elements.resetConfirm, elements.resetConfirmError],
  ]);
  elements.resetLogin.hidden = true;

  const tokenValid =
    pendingResetToken.length > 0 && pendingResetToken.length <= 128;

  elements.resetForm.hidden = !tokenValid;
  elements.resetInvalid.hidden = tokenValid;
  elements.resetSuccess.hidden = true;

  if (tokenValid) {
    elements.resetPassword.focus();
  }
}

function getSafeNextPath(rawValue) {
  if (typeof rawValue !== 'string') return '';

  const value = rawValue.trim();
  if (
    !value ||
    value.length > MAX_NEXT_PATH_LENGTH ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.startsWith('/\\') ||
    /[\u0000-\u001f\u007f\\]/.test(value)
  ) {
    return '';
  }

  try {
    const parsed = new URL(value, window.location.origin);
    if (parsed.origin !== window.location.origin) {
      return '';
    }
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return '';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '';
  }
}

function extractSensitiveParams() {
  const url = new URL(window.location.href);
  const params = url.searchParams;
  const values = {};

  for (const key of SENSITIVE_PARAMS) {
    values[key] = (params.get(key) ?? '').trim();
  }

  const rawNext = params.get('next') ?? '';
  params.delete('next');

  for (const key of SENSITIVE_PARAMS) {
    params.delete(key);
  }

  let nextPath = getSafeNextPath(rawNext);
  if (!nextPath) {
    const query = params.toString();
    const candidate = `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
    if (url.pathname !== '/' || query || url.hash) {
      nextPath = getSafeNextPath(candidate);
    }
  }

  pendingNextPath = nextPath;

  const query = nextPath
    ? `next=${encodeURIComponent(nextPath)}`
    : params.toString();
  const nextUrl = `${url.pathname}${query ? `?${query}` : ''}${
    nextPath ? '' : url.hash
  }`;
  const currentUrl = `${url.pathname}${url.search}${url.hash}`;

  if (nextUrl !== currentUrl) {
    try {
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      // URL tetap aman bila browser menolak replaceState.
    }
  }

  return values;
}

function restorePendingNextPath() {
  const nextPath = pendingNextPath;
  pendingNextPath = '';
  if (!nextPath) return;

  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentUrl === nextPath) return;

  try {
    window.history.replaceState(window.history.state, '', nextPath);
  } catch {
    // Bila restore gagal, pengguna tetap masuk ke halaman utama.
  }
}

function closeOpenDialogs() {
  document.querySelectorAll('dialog[open]').forEach((dialog) => {
    try {
      dialog.close();
    } catch {
      // Abaikan dialog yang tidak dapat ditutup secara programatik.
    }
  });
}

function clearSensitiveUi() {
  const containers = [
    '#items-list',
    '#filter-chips',
    '#tag-options',
    '#sheet-tag-options',
    '#tag-manager-list',
    '#tag-chips',
    '#tag-suggestions-list',
  ];

  containers.forEach((selector) => {
    document.querySelector(selector)?.replaceChildren();
  });

  const status = document.querySelector('#items-status');
  if (status) {
    status.textContent = 'Memuat item…';
    status.classList.remove('error', 'empty');
  }
}

function lockApp() {
  const elements = getElements();
  document.body.classList.add('auth-locked');
  elements.authGate.hidden = false;
}

function unlockApp() {
  const elements = getElements();
  document.body.classList.remove('auth-locked');
  elements.authGate.hidden = true;
}

async function enterApp(user) {
  getElements();
  currentUser = user ?? null;
  pendingResetToken = '';
  restorePendingNextPath();
  unlockApp();
  setOnUnauthorized(handleUnauthorized);

  try {
    await callbacks.onAuthenticated?.(user);
  } catch (error) {
    console.error('Gagal memuat aplikasi setelah autentikasi:', error);
    currentUser = null;
    lockApp();
    showLoadError(
      'Aplikasi gagal dimuat. Muat ulang halaman lalu coba lagi.',
    );
  }
}

function leaveApp(
  message = SESSION_EXPIRED_MESSAGE,
  { variant = 'error' } = {},
) {
  getElements();
  currentUser = null;
  pendingResetToken = '';
  pendingNextPath = '';
  setOnUnauthorized(null);
  closeOpenDialogs();
  clearSensitiveUi();
  lockApp();
  clearAllAuthAlerts();
  setView('login');
  setAlert(els.loginError, message, variant === 'success' ? 'success' : 'error');
  callbacks.onUnauthenticated?.(message, variant);
}

export function handleUnauthorized(
  message = SESSION_EXPIRED_MESSAGE,
  options = {},
) {
  // Abaikan 401 susulan dari request lama setelah sesi sudah ditutup agar
  // tidak membersihkan form login yang sedang diisi pengguna.
  if (!currentUser) return;

  const text =
    typeof message === 'string' && message.trim()
      ? message.trim()
      : SESSION_EXPIRED_MESSAGE;
  leaveApp(text, options);
}

async function processVerification(token, sequence) {
  const elements = getElements();
  showVerifyView({ status: 'loading', message: 'Memverifikasi email Anda…' });
  elements.verifyLogin.hidden = true;

  try {
    const payload = await verifyEmail(token);
    if (sequence !== bootSequence) return;

    showVerifyStatus(
      'success',
      payload?.message ||
        'Email berhasil diverifikasi. Silakan masuk ke akun Anda.',
    );
    elements.verifyLogin.hidden = false;
  } catch (error) {
    if (sequence !== bootSequence) return;

    const message =
      error?.status === 400
        ? 'Tautan verifikasi tidak valid, sudah dipakai, atau kedaluwarsa. Minta tautan baru di bawah.'
        : getErrorMessage(
            error,
            'Gagal memverifikasi email. Silakan coba lagi.',
          );
    showVerifyStatus('error', message);
    elements.verifyLogin.hidden = true;
  }
}

async function boot() {
  const elements = getElements();
  const sequence = ++bootSequence;
  const params = extractSensitiveParams();

  showLoading();
  clearAllAuthAlerts();
  resetVerifyStatus();
  elements.loginResendWrap.hidden = true;

  if (params.invite) {
    elements.registerInvite.value = params.invite;
  }

  if (params.verify) {
    await processVerification(params.verify, sequence);
    return;
  }

  if (params.reset) {
    showResetView(params.reset);
    return;
  }

  if (params.invite) {
    setView('register');
    return;
  }

  if (sequence !== bootSequence) return;

  try {
    const payload = await fetchMe();
    const user = payload?.user;
    if (!user) {
      throw new Error('Respons sesi tidak valid.');
    }
    if (sequence !== bootSequence) return;
    await enterApp(user);
  } catch (error) {
    if (sequence !== bootSequence) return;

    if (error?.status === 401) {
      setView('login');
      callbacks.onUnauthenticated?.();
      return;
    }

    showLoadError(
      getErrorMessage(
        error,
        'Tidak dapat memeriksa sesi. Periksa koneksi Anda lalu coba lagi.',
      ),
    );
  }
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const elements = getElements();
  clearAlert(elements.loginError);
  elements.loginResendWrap.hidden = true;

  let firstInvalid = null;
  const emailResult = validateEmailField(
    elements.loginEmail,
    elements.loginEmailError,
  );
  if (!emailResult.valid) {
    firstInvalid = elements.loginEmail;
  }

  if (!elements.loginPassword.value) {
    setFieldError(
      elements.loginPassword,
      elements.loginPasswordError,
      'Kata sandi wajib diisi.',
    );
    firstInvalid ??= elements.loginPassword;
  } else {
    clearFieldError(elements.loginPassword, elements.loginPasswordError);
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  setFormBusy(elements.loginForm, elements.loginSubmit, true);

  try {
    await login(emailResult.value, elements.loginPassword.value);
    const payload = await fetchMe();
    if (!payload?.user) {
      throw new Error('Data pengguna tidak ditemukan.');
    }
    await enterApp(payload.user);
  } catch (error) {
    if (error?.status === 403) {
      setAlert(
        elements.loginError,
        'Email Anda belum diverifikasi. Periksa kotak masuk Anda atau kirim ulang tautan verifikasi.',
        'error',
      );
      elements.loginResendWrap.hidden = false;
      elements.resendEmail.value = emailResult.value;
    } else if (error?.status === 401) {
      setAlert(
        elements.loginError,
        'Email atau kata sandi salah.',
        'error',
      );
    } else {
      setAlert(
        elements.loginError,
        getErrorMessage(error, 'Gagal masuk. Silakan coba lagi.'),
        'error',
      );
    }
  } finally {
    setFormBusy(elements.loginForm, elements.loginSubmit, false);
  }
}

async function handleRegisterSubmit(event) {
  event.preventDefault();
  const elements = getElements();
  clearAlert(elements.registerError);
  clearFormFieldErrors([
    [elements.registerName, elements.registerNameError],
    [elements.registerEmail, elements.registerEmailError],
    [elements.registerPassword, elements.registerPasswordError],
    [elements.registerConfirm, elements.registerConfirmError],
    [elements.registerInvite, elements.registerInviteError],
  ]);

  let firstInvalid = null;
  const displayName = elements.registerName.value.trim();
  if (!displayName) {
    setFieldError(
      elements.registerName,
      elements.registerNameError,
      'Nama wajib diisi.',
    );
    firstInvalid = elements.registerName;
  } else if (displayName.length > 80) {
    setFieldError(
      elements.registerName,
      elements.registerNameError,
      'Nama maksimal 80 karakter.',
    );
    firstInvalid = elements.registerName;
  }

  const emailResult = validateEmailField(
    elements.registerEmail,
    elements.registerEmailError,
  );
  if (!emailResult.valid) {
    firstInvalid ??= elements.registerEmail;
  }

  const passwordResult = validateNewPassword(
    elements.registerPassword,
    elements.registerPasswordError,
    elements.registerConfirm,
    elements.registerConfirmError,
  );
  if (!passwordResult.valid) {
    firstInvalid ??= passwordResult.firstInvalid;
  }

  const invite = elements.registerInvite.value.trim();
  if (!invite) {
    setFieldError(
      elements.registerInvite,
      elements.registerInviteError,
      'Kode undangan wajib diisi.',
    );
    firstInvalid ??= elements.registerInvite;
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  setFormBusy(elements.registerForm, elements.registerSubmit, true);

  try {
    await register({
      token: invite,
      email: emailResult.value,
      password: passwordResult.password,
      displayName,
    });

    elements.registerForm.reset();
    clearFormFieldErrors([
      [elements.registerName, elements.registerNameError],
      [elements.registerEmail, elements.registerEmailError],
      [elements.registerPassword, elements.registerPasswordError],
      [elements.registerConfirm, elements.registerConfirmError],
      [elements.registerInvite, elements.registerInviteError],
    ]);
    elements.resendEmail.value = emailResult.value;
    showVerifyView({
      status: 'success',
      message:
        'Pendaftaran berhasil. Tautan verifikasi telah dikirim ke email Anda. Silakan verifikasi sebelum masuk.',
    });
  } catch (error) {
    const message =
      error?.status === 400
        ? 'Pendaftaran gagal. Pastikan kode undangan masih berlaku, email belum terdaftar, dan data sudah benar.'
        : getErrorMessage(
            error,
            'Gagal mendaftar. Periksa kembali data pendaftaran.',
          );
    setAlert(elements.registerError, message, 'error');
  } finally {
    setFormBusy(elements.registerForm, elements.registerSubmit, false);
  }
}

async function handleForgotSubmit(event) {
  event.preventDefault();
  const elements = getElements();
  clearAlert(elements.forgotError);
  clearAlert(elements.forgotSuccess);

  const emailResult = validateEmailField(
    elements.forgotEmail,
    elements.forgotEmailError,
  );
  if (!emailResult.valid) {
    elements.forgotEmail.focus();
    return;
  }

  setFormBusy(elements.forgotForm, elements.forgotSubmit, true);

  try {
    const payload = await forgotPassword(emailResult.value);
    setAlert(
      elements.forgotSuccess,
      payload?.message || GENERIC_FORGOT_MESSAGE,
      'success',
    );
  } catch (error) {
    setAlert(
      elements.forgotError,
      getErrorMessage(
        error,
        'Gagal meminta pengaturan ulang kata sandi. Silakan coba lagi.',
      ),
      'error',
    );
  } finally {
    setFormBusy(elements.forgotForm, elements.forgotSubmit, false);
  }
}

async function handleResetSubmit(event) {
  event.preventDefault();
  const elements = getElements();
  clearAlert(elements.resetError);
  clearAlert(elements.resetSuccess);

  if (!pendingResetToken) {
    showResetView('');
    return;
  }

  const passwordResult = validateNewPassword(
    elements.resetPassword,
    elements.resetPasswordError,
    elements.resetConfirm,
    elements.resetConfirmError,
  );
  if (!passwordResult.valid) {
    passwordResult.firstInvalid?.focus();
    return;
  }

  setFormBusy(elements.resetForm, elements.resetSubmit, true);

  try {
    const payload = await resetPassword(
      pendingResetToken,
      passwordResult.password,
    );
    pendingResetToken = '';
    elements.resetForm.reset();
    elements.resetForm.hidden = true;
    setAlert(
      elements.resetSuccess,
      payload?.message ||
        'Kata sandi berhasil diatur ulang. Silakan masuk dengan kata sandi baru Anda.',
      'success',
    );
    elements.resetLogin.hidden = false;
    elements.resetLogin.focus();
  } catch (error) {
    const message =
      error?.status === 400
        ? 'Token reset tidak valid atau sudah kedaluwarsa. Minta tautan baru untuk mengatur ulang kata sandi.'
        : getErrorMessage(
            error,
            'Gagal mengatur ulang kata sandi. Silakan coba lagi.',
          );
    setAlert(elements.resetError, message, 'error');
  } finally {
    setFormBusy(elements.resetForm, elements.resetSubmit, false);
  }
}

async function handleResendSubmit(event) {
  event.preventDefault();
  const elements = getElements();
  clearAlert(elements.resendMessage);

  const emailResult = validateEmailField(
    elements.resendEmail,
    elements.resendEmailError,
  );
  if (!emailResult.valid) {
    elements.resendEmail.focus();
    return;
  }

  setFormBusy(elements.resendForm, elements.resendSubmit, true);

  try {
    const payload = await resendVerification(emailResult.value);
    setAlert(
      elements.resendMessage,
      payload?.message || GENERIC_RESEND_MESSAGE,
      'success',
    );
  } catch (error) {
    setAlert(
      elements.resendMessage,
      getErrorMessage(
        error,
        'Gagal mengirim ulang verifikasi. Silakan coba lagi.',
      ),
      'error',
    );
  } finally {
    setFormBusy(elements.resendForm, elements.resendSubmit, false);
  }
}

function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;
  const elements = getElements();

  elements.modeTabButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.authMode === 'register') {
        setView('register');
      } else {
        setView('login');
      }
    });
  });

  elements.openRegister.addEventListener('click', () => {
    setView('register');
  });
  elements.openLogin.addEventListener('click', () => {
    setView('login');
  });
  elements.openForgot.addEventListener('click', () => {
    elements.forgotEmail.value = elements.loginEmail.value.trim();
    clearAlert(elements.forgotError);
    clearAlert(elements.forgotSuccess);
    setView('forgot');
    elements.forgotEmail.focus();
  });
  elements.forgotBack.addEventListener('click', () => {
    setView('login');
  });
  elements.resetBack.addEventListener('click', () => {
    setView('login');
  });
  elements.resetRequestNew.addEventListener('click', () => {
    elements.forgotEmail.value = elements.loginEmail.value.trim();
    clearAlert(elements.forgotError);
    clearAlert(elements.forgotSuccess);
    setView('forgot');
    elements.forgotEmail.focus();
  });
  elements.resetLogin.addEventListener('click', () => {
    setView('login');
    elements.loginEmail.focus();
  });
  elements.verifyLogin.addEventListener('click', () => {
    setView('login');
    elements.loginEmail.focus();
  });
  elements.verifyBack.addEventListener('click', () => {
    setView('login');
    elements.loginEmail.focus();
  });
  elements.openVerify.addEventListener('click', () => {
    elements.resendEmail.value = elements.loginEmail.value.trim();
    showVerifyView();
    elements.resendEmail.focus();
  });
  elements.retry.addEventListener('click', () => {
    boot();
  });

  elements.loginForm.addEventListener('submit', handleLoginSubmit);
  elements.registerForm.addEventListener('submit', handleRegisterSubmit);
  elements.forgotForm.addEventListener('submit', handleForgotSubmit);
  elements.resetForm.addEventListener('submit', handleResetSubmit);
  elements.resendForm.addEventListener('submit', handleResendSubmit);

  bindInputClear(
    elements.loginEmail,
    elements.loginEmailError,
    elements.loginError,
  );
  bindInputClear(
    elements.loginPassword,
    elements.loginPasswordError,
    elements.loginError,
  );
  bindInputClear(
    elements.registerName,
    elements.registerNameError,
    elements.registerError,
  );
  bindInputClear(
    elements.registerEmail,
    elements.registerEmailError,
    elements.registerError,
  );
  bindInputClear(
    elements.registerPassword,
    elements.registerPasswordError,
    elements.registerError,
  );
  bindInputClear(
    elements.registerConfirm,
    elements.registerConfirmError,
    elements.registerError,
  );
  bindInputClear(
    elements.registerInvite,
    elements.registerInviteError,
    elements.registerError,
  );
  bindInputClear(
    elements.forgotEmail,
    elements.forgotEmailError,
    elements.forgotError,
  );
  bindInputClear(
    elements.resetPassword,
    elements.resetPasswordError,
    elements.resetError,
  );
  bindInputClear(
    elements.resetConfirm,
    elements.resetConfirmError,
    elements.resetError,
  );
  bindInputClear(
    elements.resendEmail,
    elements.resendEmailError,
    elements.resendMessage,
  );
}

export function initAuthGate({
  onAuthenticated = null,
  onUnauthenticated = null,
} = {}) {
  callbacks = {
    onAuthenticated:
      typeof onAuthenticated === 'function' ? onAuthenticated : null,
    onUnauthenticated:
      typeof onUnauthenticated === 'function' ? onUnauthenticated : null,
  };

  getElements();
  bindEvents();
  return boot();
}

function isAuthEntryScript() {
  if (typeof document === 'undefined') return false;

  const scripts = document.querySelectorAll('script[type="module"][src]');
  return Array.from(scripts).some((script) => {
    const src = script.getAttribute('src') || '';
    return /(?:^|\/)js\/auth\.js(?:[?#].*)?$/.test(src);
  });
}

function autoBoot() {
  if (!isAuthEntryScript()) return;

  initAuthGate({
    onAuthenticated: async () => {
      await import('./main.js');
    },
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoBoot, { once: true });
  } else {
    autoBoot();
  }
}
