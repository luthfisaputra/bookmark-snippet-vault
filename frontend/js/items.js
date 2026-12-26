import { itemsHeading, itemsList, itemsStatus } from './dom.js';
import { state } from './state.js';
import { formatItemDate, getSafeHttpUrl } from './utils.js';
import { fetchItems as fetchItemsRequest } from './api.js';
import { copyText, createIcon } from './ui.js';
import { highlightCode } from './highlight.js';
import {
  createPlatformChip,
  createVideoPreview,
  detectVideoHint,
  getPlatformInfo,
  loadCardVideoPreview,
  setPreviewThumbnail,
} from './preview.js';

let callbacks = {
  onTagSelect: null,
  onEditItem: null,
  onDeleteItem: null,
  onOpenAddItem: null,
  onResetFilters: null,
};

export function initItems(handlers = {}) {
  callbacks = { ...callbacks, ...handlers };
}

export function setItemsStatus(message, variant = '') {
  itemsStatus.textContent = message;
  itemsStatus.className = 'items-status';

  if (variant) {
    itemsStatus.classList.add(variant);
  }
}

// Item cards
let codeBlockCounter = 0;

export function createSnippetContent(content, language) {
  const pre = document.createElement('pre');
  pre.className = 'item-code';

  const code = document.createElement('code');
  code.append(highlightCode(content, language));
  pre.append(code);

  const lines = content.split('\n').length;
  const shouldCollapse = lines > 12 || content.length > 1200;

  if (!shouldCollapse) return pre;

  const wrap = document.createElement('div');
  wrap.className = 'item-code-wrap is-collapsed';
  pre.id = `item-code-${++codeBlockCounter}`;
  wrap.append(pre);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'code-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', pre.id);

  const collapsedLabel =
    lines > 1 ? `Tampilkan semua (${lines} baris)` : 'Tampilkan semua';

  const toggleLabel = document.createElement('span');
  toggleLabel.textContent = collapsedLabel;
  toggle.append(createIcon('chevron-down'), toggleLabel);

  toggle.addEventListener('click', () => {
    const willExpand = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(willExpand));
    wrap.classList.toggle('is-collapsed', !willExpand);
    toggleLabel.textContent = willExpand ? 'Ringkas kode' : collapsedLabel;
  });

  wrap.append(toggle);
  return wrap;
}

export function createItemCard(item) {
  const card = document.createElement('article');
  card.className = 'item-card';

  const content =
    typeof item.content === 'string' ? item.content : String(item.content ?? '');
  const safeUrl = item.type === 'bookmark' ? getSafeHttpUrl(content) : null;
  const platform = safeUrl ? getPlatformInfo(safeUrl) : null;

  const meta = document.createElement('div');
  meta.className = 'item-card-meta';

  const typeBadge = document.createElement('span');
  typeBadge.className = `item-type item-type--${item.type}`;
  typeBadge.append(
    createIcon(item.type === 'snippet' ? 'code' : 'bookmark'),
    document.createTextNode(item.type === 'snippet' ? 'Snippet' : 'Bookmark'),
  );
  meta.append(typeBadge);

  const language =
    typeof item.language === 'string' ? item.language.trim() : '';
  if (item.type === 'snippet' && language) {
    const languageBadge = document.createElement('span');
    languageBadge.className = 'item-language';
    languageBadge.textContent = language;
    meta.append(languageBadge);
  }

  if (platform) {
    meta.append(createPlatformChip(platform));
  }

  const formattedDate = formatItemDate(item.created_at);
  if (formattedDate) {
    const time = document.createElement('time');
    time.className = 'item-date';
    time.dateTime = formattedDate.iso;
    time.textContent = formattedDate.label;
    meta.append(time);
  }

  const title = document.createElement('h3');
  title.className = 'item-title';
  title.textContent = item.title;

  card.append(meta, title);

  if (item.type === 'snippet') {
    card.append(createSnippetContent(content, item.language));
  } else if (safeUrl) {
    let previewElement = null;
    const videoHint = detectVideoHint(safeUrl, platform);

    if (videoHint) {
      previewElement = createVideoPreview({
        safeUrl,
        title: item.title,
        platform,
      });

      if (videoHint.thumbnailUrl) {
        setPreviewThumbnail(previewElement, videoHint.thumbnailUrl);
      }

      card.append(previewElement);
    }

    const link = document.createElement('a');
    link.className = 'item-url';
    link.href = safeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(createIcon('external-link'));

    const linkText = document.createElement('span');
    linkText.className = 'item-url-text';
    linkText.textContent = content.trim();
    link.append(linkText);
    card.append(link);

    if (!videoHint || videoHint.provider !== 'youtube') {
      loadCardVideoPreview({
        card,
        preview: previewElement,
        urlElement: link,
        safeUrl,
        title: item.title,
        platform,
        videoHint,
      });
    }
  } else {
    const contentElement = document.createElement('p');
    contentElement.className = 'item-content';
    contentElement.textContent = content;
    card.append(contentElement);
  }

  const notes = typeof item.notes === 'string' ? item.notes.trim() : '';
  if (item.type === 'bookmark' && notes) {
    const notesElement = document.createElement('p');
    notesElement.className = 'item-notes';
    notesElement.textContent = notes;
    card.append(notesElement);
  }

  const footer = document.createElement('div');
  footer.className = 'item-card-footer';

  if (Array.isArray(item.tags) && item.tags.length > 0) {
    const tags = document.createElement('div');
    tags.className = 'item-tags';

    item.tags.forEach((tag) => {
      const tagButton = document.createElement('button');
      tagButton.type = 'button';
      tagButton.className = 'item-tag';
      tagButton.textContent = `#${tag}`;
      tagButton.setAttribute('aria-label', `Filter berdasarkan tag #${tag}`);
      tagButton.addEventListener('click', () => {
        callbacks.onTagSelect?.(tag);
      });
      tags.append(tagButton);
    });

    footer.append(tags);
  }

  const actions = document.createElement('div');
  actions.className = 'item-actions';

  if (item.type === 'snippet') {
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'btn btn-primary btn-sm';

    const copyLabel = document.createElement('span');
    copyLabel.className = 'btn-label';
    copyLabel.textContent = 'Copy';

    copyButton.append(createIcon('copy'), copyLabel);
    copyButton.addEventListener('click', () => {
      copyText(content, copyButton);
    });
    actions.append(copyButton);
  } else if (safeUrl) {
    const openLink = document.createElement('a');
    openLink.href = safeUrl;
    openLink.className = 'btn btn-primary btn-sm';
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.append(createIcon('external-link'), 'Buka link');
    actions.append(openLink);
  }

  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.className = 'btn btn-secondary btn-sm';
  editButton.append(createIcon('edit'), 'Edit');
  editButton.addEventListener('click', () => {
    callbacks.onEditItem?.(item);
  });
  actions.append(editButton);

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'btn btn-ghost btn-sm delete-button';
  deleteButton.append(createIcon('trash'), 'Hapus');
  deleteButton.addEventListener('click', () => {
    callbacks.onDeleteItem?.(item);
  });
  actions.append(deleteButton);

  footer.append(actions);
  card.append(footer);

  return card;
}

// Item list states
export function createStateBlock({
  icon,
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  variant = '',
}) {
  const stateElement = document.createElement('div');
  stateElement.className = `items-state${variant ? ` items-state--${variant}` : ''}`;

  const iconWrap = document.createElement('span');
  iconWrap.className = 'items-state-icon';
  iconWrap.append(createIcon(icon));

  const heading = document.createElement('h3');
  heading.className = 'items-state-title';
  heading.textContent = title;

  const text = document.createElement('p');
  text.className = 'items-state-text';
  text.textContent = description;

  stateElement.append(iconWrap, heading, text);

  if (actionLabel && onAction) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className =
      variant === 'error' ? 'btn btn-secondary' : 'btn btn-primary';
    if (actionIcon) {
      button.append(createIcon(actionIcon));
    }
    button.append(actionLabel);
    button.addEventListener('click', onAction);
    stateElement.append(button);
  }

  return stateElement;
}

export function renderEmptyState() {
  if (state.filters.search || state.filters.type || state.filters.tag) {
    setItemsStatus('Tidak ada item yang cocok dengan filter.', 'empty');
    itemsList.append(
      createStateBlock({
        icon: 'search',
        title: 'Tidak ada yang cocok',
        description:
          'Coba ubah kata kunci atau hapus beberapa filter yang sedang aktif.',
        actionLabel: 'Reset filter',
        actionIcon: 'refresh',
        onAction: () => {
          callbacks.onResetFilters?.();
        },
      }),
    );
    return;
  }

  setItemsStatus('Belum ada item.', 'empty');
  itemsList.append(
    createStateBlock({
      icon: 'bookmark',
      title: 'Vault masih kosong',
      description:
        'Simpan bookmark atau snippet pertama agar referensimu mudah ditemukan lagi.',
      actionLabel: 'Tambah item pertama',
      actionIcon: 'plus',
      onAction: () => {
        callbacks.onOpenAddItem?.();
      },
    }),
  );
}

export function renderErrorState(message) {
  itemsList.replaceChildren();
  setItemsStatus('Gagal memuat item.', 'error');
  itemsList.append(
    createStateBlock({
      variant: 'error',
      icon: 'alert-circle',
      title: 'Gagal memuat item',
      description: message,
      actionLabel: 'Coba lagi',
      actionIcon: 'refresh',
      onAction: () => fetchItems(),
    }),
  );
}

export function renderLoadingState() {
  itemsList.replaceChildren();

  const fragment = document.createDocumentFragment();

  for (let index = 0; index < 3; index += 1) {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.setAttribute('aria-hidden', 'true');

    const badge = document.createElement('span');
    badge.className = 'skeleton-line skeleton-badge';
    const titleLine = document.createElement('span');
    titleLine.className = 'skeleton-line skeleton-title';
    const block = document.createElement('span');
    block.className = 'skeleton-block';

    const row = document.createElement('div');
    row.className = 'skeleton-row';

    for (let pillIndex = 0; pillIndex < 2; pillIndex += 1) {
      const pill = document.createElement('span');
      pill.className = 'skeleton-pill';
      row.append(pill);
    }

    const actionPill = document.createElement('span');
    actionPill.className = 'skeleton-pill skeleton-action';
    row.append(actionPill);

    card.append(badge, titleLine, block, row);
    fragment.append(card);
  }

  itemsList.append(fragment);
}

// Item list & states
export function focusItemsHeading() {
  itemsHeading.focus();
}

export function renderItems(items) {
  itemsList.replaceChildren();

  if (items.length === 0) {
    renderEmptyState();
    return;
  }

  setItemsStatus(`${items.length} item`);

  items.forEach((item) => {
    itemsList.append(createItemCard(item));
  });
}

let itemsAbortController = null;

export async function fetchItems() {
  if (itemsAbortController) {
    itemsAbortController.abort();
  }

  const controller = new AbortController();
  itemsAbortController = controller;

  setItemsStatus('Memuat item…');
  renderLoadingState();
  itemsList.setAttribute('aria-busy', 'true');

  try {
    const { items } = await fetchItemsRequest(state.filters, {
      signal: controller.signal,
    });

    if (controller !== itemsAbortController) return;

    renderItems(items);
  } catch (error) {
    if (error?.name === 'AbortError' || controller !== itemsAbortController) {
      return;
    }

    if (error instanceof TypeError) {
      renderErrorState(
        'Tidak dapat terhubung ke server. Pastikan backend berjalan, lalu coba lagi.',
      );
      return;
    }

    renderErrorState(
      error instanceof Error ? error.message : 'Gagal memuat item.',
    );
  } finally {
    if (controller === itemsAbortController) {
      itemsList.removeAttribute('aria-busy');
      itemsAbortController = null;
    }
  }
}
