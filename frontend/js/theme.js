import { state } from './state.js';
import {
  themeButton,
  themeColorMeta,
  themeMenu,
  themePicker,
  themeRadios,
} from './dom.js';

const THEME_STORAGE_KEY = 'vault-theme';
const THEME_LABELS = {
  system: 'Ikuti sistem',
  light: 'Terang',
  dark: 'Gelap',
};
const THEME_COLORS = {
  light: '#ffffff',
  dark: '#111a2b',
};
const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function isThemePreference(value) {
  return value === 'system' || value === 'light' || value === 'dark';
}

function resolveTheme(preference) {
  return preference === 'dark' ||
    (preference === 'system' && systemThemeQuery.matches)
    ? 'dark'
    : 'light';
}

function readStoredThemePreference() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : null;
  } catch {
    return null;
  }
}

function syncThemeControls() {
  const preference = state.themePreference;
  const label = THEME_LABELS[preference];

  themeRadios.forEach((radio) => {
    radio.checked = radio.value === preference;
  });
  themeButton.setAttribute('aria-label', `Tema tampilan: ${label}`);
  themeButton.title = `Tema tampilan: ${label}`;
}

function applyThemePreference(preference, { persist = true } = {}) {
  if (!isThemePreference(preference)) return;

  state.themePreference = preference;
  const resolvedTheme = resolveTheme(preference);
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.dataset.themePreference = preference;

  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', THEME_COLORS[resolvedTheme]);
  }

  syncThemeControls();

  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // The selected theme still applies for this page view.
    }
  }
}

export function initTheme() {
  const rootPreference = document.documentElement.dataset.themePreference;
  const initialPreference = isThemePreference(rootPreference)
    ? rootPreference
    : (readStoredThemePreference() ?? 'system');

  applyThemePreference(initialPreference, { persist: false });
}

function openThemeMenu() {
  if (!themeMenu.hidden) return;
  themeMenu.hidden = false;
  themeButton.setAttribute('aria-expanded', 'true');
}

function closeThemeMenu({ restoreFocus = false } = {}) {
  if (themeMenu.hidden) return;
  themeMenu.hidden = true;
  themeButton.setAttribute('aria-expanded', 'false');

  if (restoreFocus) {
    themeButton.focus();
  }
}

export function initThemeControls() {
  themeButton.addEventListener('click', () => {
    if (themeMenu.hidden) {
      openThemeMenu();
    } else {
      closeThemeMenu();
    }
  });

  themeRadios.forEach((radio) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;

      applyThemePreference(radio.value);
      closeThemeMenu({ restoreFocus: true });
    });
  });

  themePicker.addEventListener('focusout', (event) => {
    if (
      !themeMenu.hidden &&
      event.relatedTarget instanceof Element &&
      !themePicker.contains(event.relatedTarget)
    ) {
      closeThemeMenu();
    }
  });

  document.addEventListener('click', (event) => {
    if (
      !themeMenu.hidden &&
      event.target instanceof Node &&
      !themePicker.contains(event.target)
    ) {
      closeThemeMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !themeMenu.hidden) {
      event.preventDefault();
      closeThemeMenu({ restoreFocus: true });
    }
  });

  systemThemeQuery.addEventListener('change', () => {
    if (state.themePreference === 'system') {
      applyThemePreference('system', { persist: false });
    }
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;

    const nextPreference = isThemePreference(event.newValue)
      ? event.newValue
      : 'system';
    applyThemePreference(nextPreference, { persist: false });
  });
}
