import { getSafeHttpUrl } from './utils.js';

export const API_BASE_URL = '/api';
export const API_ITEMS_URL = `${API_BASE_URL}/items`;
export const API_LINK_PREVIEW_URL = `${API_BASE_URL}/link-preview`;
export const LINK_PREVIEW_TIMEOUT_MS = 8000;

export async function fetchItems(filters = {}, { signal } = {}) {
  const params = new URLSearchParams();
  const search = typeof filters.search === 'string' ? filters.search.trim() : '';

  if (search) params.set('search', search);
  if (filters.type) params.set('type', filters.type);
  if (filters.tag) params.set('tag', filters.tag);

  const url = params.size
    ? `${API_ITEMS_URL}?${params.toString()}`
    : API_ITEMS_URL;

  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(
      'Gagal memuat item. Pastikan backend berjalan lalu coba lagi.',
    );
  }

  return response.json();
}

async function requestItem(url, { method, body }) {
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Item tidak ditemukan. Mungkin item sudah dihapus.');
    }

    throw new Error(
      'Gagal menyimpan item. Pastikan backend berjalan lalu coba lagi.',
    );
  }

  return response.json().catch(() => null);
}

export function createItem(item) {
  return requestItem(API_ITEMS_URL, { method: 'POST', body: item });
}

export function updateItem(id, item) {
  return requestItem(`${API_ITEMS_URL}/${id}`, { method: 'PUT', body: item });
}

export async function deleteItem(id) {
  const response = await fetch(`${API_ITEMS_URL}/${id}`, {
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
