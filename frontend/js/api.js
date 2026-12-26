import { getSafeHttpUrl } from './utils.js';

export const API_BASE_URL = '/api';
export const API_ITEMS_URL = `${API_BASE_URL}/items`;
export const API_TAGS_URL = `${API_BASE_URL}/tags`;
export const API_BACKUP_URL = `${API_BASE_URL}/backup`;
export const API_LINK_PREVIEW_URL = `${API_BASE_URL}/link-preview`;
export const LINK_PREVIEW_TIMEOUT_MS = 8000;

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

  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(
      'Gagal memuat item. Pastikan backend berjalan lalu coba lagi.',
    );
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
  } = {},
) {
  const options = { method, signal };

  if (body !== undefined) {
    options.headers = {
      'Content-Type': 'application/json',
    };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    if (response.status === 404) {
      const notFoundError = new Error(notFoundMessage);
      notFoundError.status = 404;
      throw notFoundError;
    }

    throw new Error(errorMessage);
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
  });

  if (!response.ok) {
    if (response.status === 404) {
      const notFoundError = new Error(
        'Item tidak ditemukan. Mungkin item sudah dihapus.',
      );
      notFoundError.status = 404;
      throw notFoundError;
    }

    throw new Error(
      'Gagal menghapus item. Pastikan backend berjalan lalu coba lagi.',
    );
  }

  return response.json().catch(() => null);
}

export async function fetchTags({ signal } = {}) {
  const response = await fetch(API_TAGS_URL, { signal });

  if (!response.ok) {
    throw new Error(
      'Gagal memuat tag. Pastikan backend berjalan lalu coba lagi.',
    );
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
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    );

    if (!response.ok) {
      throw new Error('Link preview request failed.');
    }

    const normalized = normalizeLinkPreview(await response.json());
    if (!normalized) {
      throw new Error('Link preview response is invalid.');
    }

    return { ok: true, data: normalized };
  } catch {
    return { ok: false, data: null };
  } finally {
    window.clearTimeout(timer);
  }
}
