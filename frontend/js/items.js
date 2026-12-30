import {
  itemsHeading,
  itemsList,
  itemsStatus,
  loadMore,
  loadMoreContainer,
  loadMoreError,
} from './dom.js';
import { state } from './state.js';
import { formatItemDate, getSafeHttpUrl } from './utils.js';
import {
  fetchItems as fetchItemsRequest,
  patchItem,
  restoreItem,
} from './api.js';
import { copyText, createIcon, showToast } from './ui.js';
import { highlightCode } from './highlight.js';
import { refreshTagMeta } from './tags.js';
import {
  createPlatformChip,
  createVideoPreview,
  detectVideoHint,
  getPlatformInfo,
  loadCardVideoPreview,
  setPreviewThumbnail,
} from './preview.js';

const PAGE_SIZE = 20;

let callbacks = {
  onTagSelect: null,
  onEditItem: null,
  onDeleteItem: null,
  onOpenAddItem: null,
  onResetFilters: null,
};

let itemsAbortController = null;
let currentItems = [];
let currentTotal = 0;
let loadMoreInFlight = false;
let cardMenuCounter = 0;
let activeCardMenu = null;

function isVisibleElement(element) {
  return (
    element instanceof HTMLElement &&
    element.isConnected &&
    element.getClientRects().length > 0
  );
}

function closeCardMenu({ restoreFocus = false } = {}) {
  if (!activeCardMenu) return;

  const { menu, button } = activeCardMenu;
  activeCardMenu = null;
  menu.hidden = true;
  button.setAttribute('aria-expanded', 'false');

  if (restoreFocus) {
    if (isVisibleElement(button)) {
      button.focus();
    } else {
      focusItemsHeading();
    }
  }
}

function openCardMenu(button, menu) {
  if (activeCardMenu && activeCardMenu.menu !== menu) {
    closeCardMenu();
  }

  menu.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  activeCardMenu = { menu, button };

  const firstItem = menu.querySelector('[role="menuitem"]');
  if (firstItem instanceof HTMLElement) {
    firstItem.focus();
  }
}

function syncBottomNavHeight() {
  const nav = document.getElementById('view-filter');
  if (!nav) return;

  const root = document.documentElement;
  const update = () => {
    const isFixed = getComputedStyle(nav).position === 'fixed';
    const height = isFixed ? Math.ceil(nav.getBoundingClientRect().height) : 0;
    root.style.setProperty('--bottom-nav-height', `${height}px`);
  };

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(update).observe(nav);
  }

  window.addEventListener('resize', update);
  update();
}

export function initItems(handlers = {}) {
  callbacks = { ...callbacks, ...handlers };
  syncBottomNavHeight();

  loadMore.addEventListener('click', () => {
    fetchItems({ append: true });
  });

  document.addEventListener('click', (event) => {
    if (!activeCardMenu) return;
    if (!(event.target instanceof Node)) return;
    if (activeCardMenu.menu.contains(event.target)) return;
    if (activeCardMenu.button.contains(event.target)) return;

    const target =
      event.target instanceof Element
        ? event.target
        : event.target.parentElement;
    const isInteractive = Boolean(
      target?.closest(
        'button, a[href], input, select, textarea, label, summary, [tabindex]:not([tabindex="-1"])',
      ),
    );

    closeCardMenu({ restoreFocus: !isInteractive });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeCardMenu) {
      event.preventDefault();
      closeCardMenu({ restoreFocus: true });
    }
  });
}

export function setItemsStatus(message, variant = '') {
  itemsStatus.textContent = message;
  itemsStatus.className = 'items-status';

  if (variant) {
    itemsStatus.classList.add(variant);
  }
}

function getActionErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return 'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.';
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

function setCardActionBusy(card, isBusy) {
  card.dataset.busy = isBusy ? 'true' : 'false';

  if (isBusy) {
    card.setAttribute('aria-busy', 'true');
  } else {
    card.removeAttribute('aria-busy');
  }

  card.querySelectorAll('[data-card-action]').forEach((button) => {
    button.disabled = isBusy;
  });
}

function syncFavoriteButton(button, isFavorite) {
  const label = isFavorite ? 'Hapus dari favorit' : 'Tandai favorit';

  button.setAttribute('aria-pressed', String(isFavorite));
  button.setAttribute('aria-label', label);
  button.title = label;
  button.classList.toggle('is-active', isFavorite);
}

function findRenderedCard(itemId) {
  const target = String(itemId);

  return (
    Array.from(itemsList.querySelectorAll('.item-card')).find(
      (card) => card.dataset.itemId === target,
    ) ?? null
  );
}

function focusAfterCardRefresh(itemId, action) {
  const card = findRenderedCard(itemId);

  if (!card) {
    focusItemsHeading();
    return;
  }

  const actionButton = action
    ? card.querySelector(`[data-card-action="${action}"]`)
    : null;

  if (isVisibleElement(actionButton)) {
    actionButton.focus();
  } else {
    focusItemsHeading();
  }
}

async function handleFavoriteToggle(item, card, button) {
  if (card.dataset.busy === 'true') return;

  const previousFavorite = Boolean(item.favorite);
  const nextFavorite = !previousFavorite;

  setCardActionBusy(card, true);
  item.favorite = nextFavorite;
  syncFavoriteButton(button, nextFavorite);

  try {
    await patchItem(item.id, { favorite: nextFavorite });
    showToast(
      nextFavorite
        ? 'Item ditandai sebagai favorit.'
        : 'Item dihapus dari favorit.',
    );
    refreshTagMeta();
    await fetchItems();
    focusAfterCardRefresh(item.id, 'favorite');
  } catch (error) {
    item.favorite = previousFavorite;
    syncFavoriteButton(button, previousFavorite);
    showToast(
      getActionErrorMessage(error, 'Gagal memperbarui favorit item.'),
      'error',
    );
    setCardActionBusy(card, false);
  }
}

async function handleArchiveToggle(item, card, isArchivedView) {
  if (card.dataset.busy === 'true') return;

  const nextArchived = !isArchivedView;

  setCardActionBusy(card, true);

  try {
    await patchItem(item.id, { archived: nextArchived });
    showToast(
      nextArchived
        ? 'Item diarsipkan.'
        : 'Item dikembalikan dari arsip.',
    );
    refreshTagMeta();
    await fetchItems();
    focusAfterCardRefresh(item.id, 'archive');
  } catch (error) {
    showToast(
      getActionErrorMessage(
        error,
        nextArchived
          ? 'Gagal mengarsipkan item.'
          : 'Gagal mengembalikan item dari arsip.',
      ),
      'error',
    );
    setCardActionBusy(card, false);
  }
}

async function handleRestoreItem(item, card) {
  if (card.dataset.busy === 'true') return;

  setCardActionBusy(card, true);

  try {
    await restoreItem(item.id);
    showToast('Item dipulihkan dari sampah.');
    refreshTagMeta();
    await fetchItems();
    focusAfterCardRefresh(item.id, 'restore');
  } catch (error) {
    showToast(
      getActionErrorMessage(error, 'Gagal memulihkan item.'),
      'error',
    );
    setCardActionBusy(card, false);
  }
}

// Item cards
let codeBlockCounter = 0;

function createCardMenuItem({ label, icon, action, danger = false, onSelect }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `item-card-menu-item${danger ? ' is-danger' : ''}`;
  button.setAttribute('role', 'menuitem');

  if (action) {
    button.dataset.cardAction = action;
  }

  button.append(createIcon(icon), label);
  button.addEventListener('click', () => {
    closeCardMenu({ restoreFocus: true });
    onSelect();
  });

  return button;
}

function createCardMenu(item, card, isTrashView) {
  const menu = document.createElement('div');
  menu.className = 'item-card-menu';
  menu.id = `item-card-menu-${++cardMenuCounter}`;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Aksi item');
  menu.hidden = true;

  if (isTrashView) {
    menu.append(
      createCardMenuItem({
        label: 'Pulihkan',
        icon: 'refresh',
        action: 'restore',
        onSelect: () => {
          handleRestoreItem(item, card);
        },
      }),
      createCardMenuItem({
        label: 'Hapus permanen',
        icon: 'trash',
        action: 'delete-permanent',
        danger: true,
        onSelect: () => {
          callbacks.onDeleteItem?.(item, { permanent: true });
        },
      }),
    );
  } else {
    menu.append(
      createCardMenuItem({
        label: 'Edit',
        icon: 'edit',
        action: 'edit',
        onSelect: () => {
          callbacks.onEditItem?.(item);
        },
      }),
      createCardMenuItem({
        label: 'Hapus',
        icon: 'trash',
        action: 'delete',
        danger: true,
        onSelect: () => {
          callbacks.onDeleteItem?.(item);
        },
      }),
    );
  }

  const menuButton = document.createElement('button');
  menuButton.type = 'button';
  menuButton.className = 'icon-btn item-quick-action item-menu-button';
  menuButton.dataset.cardAction = 'menu';
  menuButton.setAttribute('aria-haspopup', 'menu');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-controls', menu.id);
  menuButton.setAttribute('aria-label', 'Aksi lainnya');
  menuButton.title = 'Aksi lainnya';
  menuButton.append(createIcon('more'));
  menuButton.addEventListener('click', () => {
    if (activeCardMenu?.menu === menu) {
      closeCardMenu({ restoreFocus: true });
    } else {
      openCardMenu(menuButton, menu);
    }
  });

  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      closeCardMenu({ restoreFocus: true });
      return;
    }

    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    event.preventDefault();
    const items = Array.from(
      menu.querySelectorAll('[role="menuitem"]:not(:disabled)'),
    );
    if (items.length === 0) return;

    if (event.key === 'Home' || event.key === 'End') {
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
      return;
    }

    const currentIndex = items.indexOf(document.activeElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  });

  return { menu, menuButton };
}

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
  card.dataset.itemId = String(item.id ?? '');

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

  const primaryGroup = document.createElement('div');
  primaryGroup.className = 'item-actions-group item-actions-primary';

  const toolGroup = document.createElement('div');
  toolGroup.className = 'item-actions-group item-actions-tools';

  const secondaryGroup = document.createElement('div');
  secondaryGroup.className = 'item-actions-group item-actions-secondary';

  const view = state.filters.view;
  const isTrashView = view === 'trash';
  const isArchivedView = view === 'archived';

  if (isTrashView) {
    const restoreButton = document.createElement('button');
    restoreButton.type = 'button';
    restoreButton.className = 'btn btn-primary btn-sm';
    restoreButton.dataset.cardAction = 'restore';
    restoreButton.append(createIcon('refresh'), 'Pulihkan');
    restoreButton.addEventListener('click', () => {
      handleRestoreItem(item, card);
    });
    primaryGroup.append(restoreButton);

    const permanentButton = document.createElement('button');
    permanentButton.type = 'button';
    permanentButton.className = 'btn btn-ghost btn-sm delete-button';
    permanentButton.dataset.cardAction = 'delete-permanent';
    permanentButton.append(createIcon('trash'), 'Hapus permanen');
    permanentButton.addEventListener('click', () => {
      callbacks.onDeleteItem?.(item, { permanent: true });
    });
    secondaryGroup.append(permanentButton);
  } else {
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
      primaryGroup.append(copyButton);
    } else if (safeUrl) {
      const openLink = document.createElement('a');
      openLink.href = safeUrl;
      openLink.className = 'btn btn-primary btn-sm';
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.append(createIcon('external-link'), 'Buka link');
      primaryGroup.append(openLink);
    }

    const favoriteButton = document.createElement('button');
    favoriteButton.type = 'button';
    favoriteButton.className = 'icon-btn item-quick-action favorite-button';
    favoriteButton.dataset.cardAction = 'favorite';
    syncFavoriteButton(favoriteButton, Boolean(item.favorite));
    favoriteButton.append(createIcon('star'));
    favoriteButton.addEventListener('click', () => {
      handleFavoriteToggle(item, card, favoriteButton);
    });
    toolGroup.append(favoriteButton);

    const archiveButton = document.createElement('button');
    archiveButton.type = 'button';
    archiveButton.className = 'icon-btn item-quick-action archive-button';
    archiveButton.dataset.cardAction = 'archive';
    const archiveLabel = isArchivedView
      ? 'Kembalikan dari arsip'
      : 'Arsipkan';
    archiveButton.setAttribute('aria-label', archiveLabel);
    archiveButton.title = archiveLabel;
    archiveButton.append(createIcon('archive'));
    archiveButton.addEventListener('click', () => {
      handleArchiveToggle(item, card, isArchivedView);
    });
    toolGroup.append(archiveButton);

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'btn btn-ghost btn-sm';
    editButton.dataset.cardAction = 'edit';
    editButton.append(createIcon('edit'), 'Edit');
    editButton.addEventListener('click', () => {
      callbacks.onEditItem?.(item);
    });
    secondaryGroup.append(editButton);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'btn btn-ghost btn-sm delete-button';
    deleteButton.dataset.cardAction = 'delete';
    deleteButton.append(createIcon('trash'), 'Hapus');
    deleteButton.addEventListener('click', () => {
      callbacks.onDeleteItem?.(item);
    });
    secondaryGroup.append(deleteButton);
  }

  const { menu: cardMenu, menuButton } = createCardMenu(
    item,
    card,
    isTrashView,
  );
  toolGroup.append(menuButton);

  [primaryGroup, toolGroup, secondaryGroup].forEach((group) => {
    if (group.childElementCount > 0) {
      actions.append(group);
    }
  });

  actions.append(cardMenu);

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

  const view = state.filters.view;

  if (view === 'favorites') {
    setItemsStatus('Belum ada item favorit.', 'empty');
    itemsList.append(
      createStateBlock({
        icon: 'star',
        title: 'Belum ada item favorit',
        description:
          'Tandai item dengan ikon bintang agar mudah ditemukan di sini.',
      }),
    );
    return;
  }

  if (view === 'archived') {
    setItemsStatus('Arsip masih kosong.', 'empty');
    itemsList.append(
      createStateBlock({
        icon: 'archive',
        title: 'Arsip masih kosong',
        description:
          'Item yang diarsipkan akan muncul di sini dan tetap bisa dikembalikan.',
      }),
    );
    return;
  }

  if (view === 'trash') {
    setItemsStatus('Sampah kosong.', 'empty');
    itemsList.append(
      createStateBlock({
        icon: 'trash',
        title: 'Sampah kosong',
        description:
          'Item yang dipindahkan ke sampah akan muncul di sini.',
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
  currentItems = [];
  currentTotal = 0;
  resetLoadMoreUi();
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
  currentItems = [];
  currentTotal = 0;
  resetLoadMoreUi();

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

// Bersihkan daftar, request, dan state internal item saat sesi berakhir.
export function resetItemsForSession() {
  if (itemsAbortController) {
    itemsAbortController.abort();
    itemsAbortController = null;
  }

  closeCardMenu();
  currentItems = [];
  currentTotal = 0;
  loadMoreInFlight = false;
  itemsList.replaceChildren();
  itemsList.removeAttribute('aria-busy');
  resetLoadMoreUi();
  setItemsStatus('Memuat item…');
}

// Item list & states
export function focusItemsHeading() {
  itemsHeading.focus();
}

function resetLoadMoreUi() {
  loadMoreContainer.hidden = true;
  loadMore.disabled = false;
  loadMore.textContent = 'Muat lebih banyak';
  loadMore.removeAttribute('aria-busy');
  loadMoreError.textContent = '';
  loadMoreError.hidden = true;
}

function setLoadMoreLoading() {
  loadMore.disabled = true;
  loadMore.textContent = 'Memuat…';
  loadMore.setAttribute('aria-busy', 'true');
  loadMoreError.textContent = '';
  loadMoreError.hidden = true;
}

function updateLoadMoreVisibility() {
  const hasMore = currentItems.length > 0 && currentItems.length < currentTotal;

  loadMoreContainer.hidden = !hasMore;
  loadMore.disabled = false;
  loadMore.textContent = 'Muat lebih banyak';
  loadMore.removeAttribute('aria-busy');
}

function updateItemsCountStatus() {
  setItemsStatus(
    `Menampilkan ${currentItems.length} dari ${currentTotal} item`,
  );
}

export function renderItems(items, total = items.length) {
  closeCardMenu();
  itemsList.replaceChildren();
  currentItems = items;
  currentTotal = total;

  if (items.length === 0) {
    resetLoadMoreUi();
    renderEmptyState();
    return;
  }

  updateItemsCountStatus();

  items.forEach((item) => {
    itemsList.append(createItemCard(item));
  });

  updateLoadMoreVisibility();
}

export async function fetchItems({ append = false } = {}) {
  if (append && (loadMoreInFlight || currentItems.length === 0)) return;

  if (itemsAbortController) {
    itemsAbortController.abort();
  }

  const controller = new AbortController();
  itemsAbortController = controller;
  const offset = append ? currentItems.length : 0;

  if (append) {
    loadMoreInFlight = true;
    setLoadMoreLoading();
    itemsList.setAttribute('aria-busy', 'true');
  } else {
    closeCardMenu();
    setItemsStatus('Memuat item…');
    renderLoadingState();
    itemsList.setAttribute('aria-busy', 'true');
  }

  try {
    const { items, total } = await fetchItemsRequest(
      { ...state.filters, limit: PAGE_SIZE, offset },
      { signal: controller.signal },
    );

    if (controller !== itemsAbortController) return;

    if (append) {
      if (items.length === 0) {
        currentTotal = total;
        updateItemsCountStatus();
        updateLoadMoreVisibility();
        loadMoreContainer.hidden = true;
        return;
      }

      currentItems = currentItems.concat(items);
      currentTotal = total;
      items.forEach((item) => {
        itemsList.append(createItemCard(item));
      });
      updateItemsCountStatus();
      updateLoadMoreVisibility();
      return;
    }

    renderItems(items, total);
  } catch (error) {
    if (error?.name === 'AbortError' || controller !== itemsAbortController) {
      return;
    }

    const message =
      error instanceof TypeError
        ? 'Tidak dapat terhubung ke server. Pastikan backend berjalan, lalu coba lagi.'
        : error instanceof Error
          ? error.message
          : 'Gagal memuat item.';

    if (append) {
      showToast(message, 'error');
      updateLoadMoreVisibility();
      loadMoreError.textContent = message;
      loadMoreError.hidden = false;
      return;
    }

    renderErrorState(message);
  } finally {
    if (controller === itemsAbortController) {
      itemsList.removeAttribute('aria-busy');
      itemsAbortController = null;
    }

    if (append) {
      loadMoreInFlight = false;
    }
  }
}
