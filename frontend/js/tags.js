import { state } from './state.js';
import { fetchTags } from './api.js';

let tagMetaRequestId = 0;
let onTagMetaChange = null;

export function initTags({ onTagMetaChange: handler } = {}) {
  onTagMetaChange = handler ?? null;
}

// Batalkan request lama dan kosongkan metadata tag antar-sesi.
export function resetTagMetaForSession() {
  tagMetaRequestId += 1;
  state.tagCounts = [];
  state.knownTags = [];
  state.tagMetaStatus = 'loading';
}

export async function refreshTagMeta() {
  const requestId = ++tagMetaRequestId;

  try {
    const tags = await fetchTags();
    if (requestId !== tagMetaRequestId) return;

    const tagCounts = [];

    if (Array.isArray(tags)) {
      tags.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        if (typeof entry.name !== 'string') return;

        const tag = entry.name.trim();
        if (!tag) return;

        const count = Number(entry.count);
        tagCounts.push({
          tag,
          count: Number.isFinite(count) ? count : 0,
        });
      });
    }

    state.tagCounts = tagCounts.sort((a, b) =>
      a.tag.localeCompare(b.tag, 'id', { sensitivity: 'base' }),
    );
    state.knownTags = state.tagCounts.map((entry) => entry.tag);
    state.tagMetaStatus = 'ready';

    onTagMetaChange?.(state.tagMetaStatus);
  } catch {
    if (requestId !== tagMetaRequestId) return;

    state.tagMetaStatus = 'error';
    // Saran tag bersifat opsional dan tidak boleh mengganggu alur utama.
    onTagMetaChange?.(state.tagMetaStatus);
  }
}
