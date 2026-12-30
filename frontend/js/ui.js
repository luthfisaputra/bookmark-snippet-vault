import { getButtonLabel, toastRegion } from './dom.js';

const copyFeedbackTimers = new WeakMap();

export function createIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');

  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#icon-${name}`);
  svg.append(use);

  return svg;
}

export function showToast(message, variant = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast--${variant}`;
  toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-atomic', 'true');

  const iconWrap = document.createElement('span');
  iconWrap.className = 'toast-icon';
  iconWrap.append(
    createIcon(variant === 'error' ? 'alert-circle' : 'check-circle'),
  );

  const messageElement = document.createElement('p');
  messageElement.className = 'toast-message';
  messageElement.textContent = message;

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'toast-close';
  closeButton.setAttribute('aria-label', 'Tutup notifikasi');
  closeButton.append(createIcon('x'));

  let timer = null;
  let startedAt = 0;
  let remaining = variant === 'error' ? 8000 : 3500;

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const removeToast = () => {
    clearTimer();
    toast.remove();
  };

  const startTimer = () => {
    if (timer !== null || remaining <= 0) return;
    startedAt = Date.now();
    timer = window.setTimeout(removeToast, remaining);
  };

  const pauseTimer = () => {
    if (timer === null) return;
    clearTimer();
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  };

  closeButton.addEventListener('click', removeToast);
  toast.addEventListener('mouseenter', pauseTimer);
  toast.addEventListener('mouseleave', startTimer);
  toast.addEventListener('focusin', pauseTimer);
  toast.addEventListener('focusout', (event) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !toast.contains(event.relatedTarget)
    ) {
      startTimer();
    }
  });

  toast.append(iconWrap, messageElement, closeButton);
  toastRegion.append(toast);

  while (toastRegion.children.length > 3) {
    toastRegion.firstElementChild.remove();
  }

  startTimer();
}

export async function copyText(
  text,
  button,
  {
    copiedLabel = 'Tersalin',
    restoredLabel = 'Copy',
    successMessage = 'Kode berhasil disalin ke clipboard.',
    errorMessage = 'Gagal menyalin kode. Silakan salin secara manual.',
  } = {},
) {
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
    showToast(errorMessage, 'error');
    return;
  }

  const label = getButtonLabel(button);
  label.textContent = copiedLabel;
  button.classList.add('copied');
  showToast(successMessage);

  window.clearTimeout(copyFeedbackTimers.get(button));
  const timer = window.setTimeout(() => {
    label.textContent = restoredLabel;
    button.classList.remove('copied');
  }, 1800);
  copyFeedbackTimers.set(button, timer);
}
