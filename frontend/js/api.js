import { getSafeHttpUrl } from './utils.js';

export const API_BASE_URL = '/api';
export const API_ITEMS_URL = `${API_BASE_URL}/items`;
export const API_TAGS_URL = `${API_BASE_URL}/tags`;
export const API_BACKUP_URL = `${API_BASE_URL}/backup`;
export const API_LINK_PREVIEW_URL = `${API_BASE_URL}/link-preview`;
export const API_AUTH_URL = `${API_BASE_URL}/auth`;
export const API_INVITES_URL = `${API_BASE_URL}/invites`;
export const LINK_PREVIEW_TIMEOUT_MS = 8000;

const RATE_LIMIT_ERROR =
  'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';

let onUnauthorized = null;

export function setOnUnauthorized(handler) {
  if (handler !== null && typeof handler !== 'function') {
    throw new TypeError('Handler unauthorized harus berupa fungsi atau null.');
  }
  onUnauthorized = handler;
}

const VIEW_PARAMS = {
  active: {},
  favorites: { favorite: 'true' },
  favorite: { favorite: 'true' },
  archived: { archived: 'true' },
  archive: { archived: 'true' },
  trash: { trashed: 'true' },
  trashed: { trashed: 'true' },
};

const DEFAULT_NOT_FOUND_MESSAGE =
  'Item tidak ditemukan. Mungkin item sudah dihapus.';
const DEFAULT_REQUEST_ERROR =
  'Permintaan gagal. Pastikan backend berjalan lalu coba lagi.';

function createResponseError(
  response,
  {
    notFoundMessage = DEFAULT_NOT_FOUND_MESSAGE,
    errorMessage = DEFAULT_REQUEST_ERROR,
    requiresAuth = true,
  } = {},
) {
  if (response.status === 401 && requiresAuth) {
    onUnauthorized?.();
  }

  const message =
    response.status === 429
      ? RATE_LIMIT_ERROR
      : response.status === 404
        ? notFoundMessage
        : errorMessage;
  const error = new Error(message);
  error.status = response.status;
  return error;
}

export async function fetchItems(filters = {}, { signal } = {}) {
  const params = new URLSearchParams();
  const search = typeof filters.search === 'string' ? filters.search.trim() : '';

  if (search) params.set('search', search);
  if (filters.type) params.set('type', filters.type);
  if (filters.tag) params.set('tag', filters.tag);

  const viewParams =
    typeof filters.view === 'string'
      ? VIEW_PARAMS[filters.view.trim().toLowerCase()]
      : null;
  if (viewParams) {
    Object.entries(viewParams).forEach(([key, value]) => {
      params.set(key, value);
    });
  }

  const sort = typeof filters.sort === 'string' ? filters.sort.trim() : '';
  if (sort) params.set('sort', sort);

  if (
    filters.limit !== undefined &&
    filters.limit !== null &&
    filters.limit !== ''
  ) {
    params.set('limit', String(filters.limit));
  }

  if (
    filters.offset !== undefined &&
    filters.offset !== null &&
    filters.offset !== ''
  ) {
    params.set('offset', String(filters.offset));
  }

  const url = params.size
    ? `${API_ITEMS_URL}?${params.toString()}`
    : API_ITEMS_URL;

  const response = await fetch(url, {
    credentials: 'same-origin',
    signal,
  });

  if (!response.ok) {
    throw createResponseError(response, {
      errorMessage:
        'Gagal memuat item. Pastikan backend berjalan lalu coba lagi.',
    });
  }

  const payload = await response.json();
  const items = Array.isArray(payload) ? payload : [];
  const totalHeader = response.headers.get('X-Total-Count');
  const parsedTotal =
    typeof totalHeader === 'string' && /^\d+$/.test(totalHeader.trim())
      ? Number(totalHeader.trim())
      : Number.NaN;
  const total = Number.isFinite(parsedTotal) ? parsedTotal : items.length;

  return { items, total };
}

async function requestJson(
  url,
  {
    method = 'GET',
    body,
    signal,
    notFoundMessage = DEFAULT_NOT_FOUND_MESSAGE,
    errorMessage = DEFAULT_REQUEST_ERROR,
    requiresAuth = true,
  } = {},
) {
  const options = { method, signal, credentials: 'same-origin' };

  if (body !== undefined) {
    options.headers = {
      'Content-Type': 'application/json',
    };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    throw createResponseError(response, {
      notFoundMessage,
      errorMessage,
      requiresAuth,
    });
  }

  return response.json().catch(() => null);
}

async function requestItem(url, { method, body, errorMessage }) {
  return requestJson(url, {
    method,
    body,
    errorMessage:
      errorMessage ??
      'Gagal menyimpan item. Pastikan backend berjalan lalu coba lagi.',
  });
}

export function createItem(item) {
  return requestItem(API_ITEMS_URL, { method: 'POST', body: item });
}

export function updateItem(id, item) {
  return requestItem(`${API_ITEMS_URL}/${id}`, { method: 'PUT', body: item });
}

export function patchItem(id, patch) {
  return requestItem(`${API_ITEMS_URL}/${id}`, {
    method: 'PATCH',
    body: patch,
    errorMessage:
      'Gagal memperbarui item. Pastikan backend berjalan lalu coba lagi.',
  });
}

export function restoreItem(id) {
  return requestJson(`${API_ITEMS_URL}/${id}/restore`, {
    method: 'POST',
    notFoundMessage: 'Item tidak ditemukan di sampah.',
    errorMessage:
      'Gagal memulihkan item. Pastikan backend berjalan lalu coba lagi.',
  });
}

export async function deleteItem(id, { permanent = false } = {}) {
  const query = permanent === true ? '?permanent=true' : '';
  const response = await fetch(`${API_ITEMS_URL}/${id}${query}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });

  if (!response.ok) {
    throw createResponseError(response, {
      notFoundMessage: 'Item tidak ditemukan. Mungkin item sudah dihapus.',
      errorMessage:
        'Gagal menghapus item. Pastikan backend berjalan lalu coba lagi.',
    });
  }

  return response.json().catch(() => null);
}

export async function fetchTags({ signal } = {}) {
  const response = await fetch(API_TAGS_URL, {
    credentials: 'same-origin',
    signal,
  });

  if (!response.ok) {
    throw createResponseError(response, {
      errorMessage: 'Gagal memuat tag. Pastikan backend berjalan lalu coba lagi.',
    });
  }

  return response.json();
}

export function renameTag(name, newName) {
  return requestJson(`${API_TAGS_URL}/${encodeURIComponent(name)}`, {
    method: 'PUT',
    body: { name: newName },
    errorMessage:
      'Gagal mengganti nama tag. Pastikan backend berjalan lalu coba lagi.',
  });
}

export function removeTag(name) {
  return requestJson(`${API_TAGS_URL}/${encodeURIComponent(name)}`, {
    method: 'DELETE',
    errorMessage:
      'Gagal menghapus tag. Pastikan backend berjalan lalu coba lagi.',
  });
}

export function fetchMe() {
  return requestJson(`${API_AUTH_URL}/me`, {
    errorMessage: 'Gagal memuat sesi. Silakan masuk kembali.',
  });
}

export function login(email, password) {
  return requestJson(`${API_AUTH_URL}/login`, {
    method: 'POST',
    body: { email, password },
    requiresAuth: false,
    errorMessage: 'Gagal masuk. Periksa email dan kata sandi Anda.',
  });
}

export function register(registration) {
  return requestJson(`${API_AUTH_URL}/register`, {
    method: 'POST',
    body: registration,
    requiresAuth: false,
    errorMessage: 'Gagal mendaftar. Periksa kembali data pendaftaran.',
  });
}

export function logout() {
  return requestJson(`${API_AUTH_URL}/logout`, {
    method: 'POST',
    requiresAuth: false,
    errorMessage: 'Gagal keluar. Silakan coba lagi.',
  });
}

export function verifyEmail(token) {
  return requestJson(`${API_AUTH_URL}/verify-email`, {
    method: 'POST',
    body: { token },
    requiresAuth: false,
    errorMessage: 'Gagal memverifikasi email. Periksa tautan verifikasi.',
  });
}

export function resendVerification(email) {
  return requestJson(`${API_AUTH_URL}/resend-verification`, {
    method: 'POST',
    body: { email },
    requiresAuth: false,
    errorMessage: 'Gagal mengirim ulang verifikasi. Silakan coba lagi.',
  });
}

export function forgotPassword(email) {
  return requestJson(`${API_AUTH_URL}/forgot-password`, {
    method: 'POST',
    body: { email },
    requiresAuth: false,
    errorMessage: 'Gagal meminta reset kata sandi. Silakan coba lagi.',
  });
}

export function resetPassword(token, password) {
  return requestJson(`${API_AUTH_URL}/reset-password`, {
    method: 'POST',
    body: { token, password },
    requiresAuth: false,
    errorMessage: 'Gagal mengatur ulang kata sandi. Periksa token reset.',
  });
}

export function changePassword(currentPassword, newPassword) {
  return requestJson(`${API_AUTH_URL}/change-password`, {
    method: 'POST',
    body: { currentPassword, newPassword },
    errorMessage: 'Gagal mengubah kata sandi. Silakan coba lagi.',
  });
}

export function fetchInvites() {
  return requestJson(API_INVITES_URL, {
    errorMessage: 'Gagal memuat daftar undangan. Silakan coba lagi.',
  });
}

export function createInvite(email) {
  return requestJson(API_INVITES_URL, {
    method: 'POST',
    body: email ? { email } : {},
    errorMessage: 'Gagal membuat undangan. Silakan coba lagi.',
  });
}

export function revokeInvite(id) {
  return requestJson(`${API_INVITES_URL}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    notFoundMessage: 'Undangan tidak ditemukan.',
    errorMessage: 'Gagal mencabut undangan. Silakan coba lagi.',
  });
}

export function exportBackup() {
  return requestJson(`${API_BACKUP_URL}/export`, {
    method: 'GET',
    errorMessage:
      'Gagal mengekspor backup. Pastikan backend berjalan lalu coba lagi.',
  });
}

export function importBackup(input, items) {
  const body =
    items === undefined &&
    input &&
    typeof input === 'object' &&
    !Array.isArray(input)
      ? input
      : { mode: input, items };

  return requestJson(`${API_BACKUP_URL}/import`, {
    method: 'POST',
    body,
    errorMessage:
      'Gagal mengimpor backup. Pastikan backend berjalan lalu coba lagi.',
  });
}

function normalizeLinkPreview(data) {
  if (!data || typeof data !== 'object') return null;

  return {
    title: typeof data.title === 'string' ? data.title.trim() : '',
    siteName: typeof data.siteName === 'string' ? data.siteName.trim() : '',
    kind: data.kind === 'video' ? 'video' : 'website',
    provider: typeof data.provider === 'string' ? data.provider : null,
    thumbnailUrl: getSafeHttpUrl(data.thumbnailUrl),
  };
}

export async function fetchLinkPreview(url) {
  const controller = new AbortController();
  const timer = window.setTimeout(
    () => controller.abort(),
    LINK_PREVIEW_TIMEOUT_MS,
  );

  try {
    const response = await fetch(
      `${API_LINK_PREVIEW_URL}?url=${encodeURIComponent(url)}`,
      {
        credentials: 'same-origin',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    );

    if (!response.ok) {
      throw createResponseError(response, {
        errorMessage: 'Gagal memuat pratinjau tautan. Silakan coba lagi.',
      });
    }

    const normalized = normalizeLinkPreview(await response.json());
    if (!normalized) {
      throw new Error('Link preview response is invalid.');
    }

    return { ok: true, data: normalized };
  } catch (error) {
    const message =
      error?.status === 429
        ? RATE_LIMIT_ERROR
        : 'Gagal memuat pratinjau tautan. Silakan coba lagi.';
    return {
      ok: false,
      data: null,
      error: message,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
