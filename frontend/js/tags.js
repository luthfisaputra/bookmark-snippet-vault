import { state } from './state.js';
import { fetchItems as fetchItemsRequest } from './api.js';

let tagMetaRequestId = 0;
let onTagMetaChange = null;

export function initTags({ onTagMetaChange: handler } = {}) {
  onTagMetaChange = handler ?? null;
}

export async function refreshTagMeta() {
  const requestId = ++tagMetaRequestId;

  try {
    const items = await fetchItemsRequest();
    if (requestId !== tagMetaRequestId) return;

    const tagMap = new Map();

    if (Array.isArray(items)) {
      items.forEach((item) => {
        if (!Array.isArray(item.tags)) return;

        const seenInItem = new Set();

        item.tags.forEach((tag) => {
          if (typeof tag !== 'string') return;

          const cleaned = tag.trim();
          if (!cleaned) return;

          const key = cleaned.toLowerCase();
          if (seenInItem.has(key)) return;
          seenInItem.add(key);

          const existing = tagMap.get(key);

          if (existing) {
            existing.count += 1;
          } else {
            tagMap.set(key, { tag: cleaned, count: 1 });
          }
        });
      });
    }

    state.tagCounts = Array.from(tagMap.values()).sort((a, b) =>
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
