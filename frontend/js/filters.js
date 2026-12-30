import {
  activeFilters,
  filterChips,
  filterSheetButton,
  filterSheetCount,
  itemsHeading,
  resetFiltersButton,
  searchClear,
  searchInput,
  sheetSortFilter,
  sheetTagEmpty,
  sheetTagOptions,
  sheetTypeFilterInputs,
  sortFilter,
  tagFilter,
  tagFilterButton,
  tagFilterButtonLabel,
  tagOptions,
  tagPopover,
  tagPopoverClose,
  tagPopoverEmpty,
  tagPopoverSearch,
  tagPopoverSearchWrap,
  typeFilterInputs,
  viewFilterInputs,
} from './dom.js';
import { state, resetFiltersState } from './state.js';
import { cleanTag } from './utils.js';
import { createIcon } from './ui.js';
import { fetchItems } from './items.js';

let searchTimer;
let onRequestTagRefresh = null;

const VIEW_LABELS = {
  active: 'Aktif',
  favorites: 'Favorit',
  archived: 'Arsip',
  trash: 'Sampah',
};

const VIEW_HEADINGS = {
  active: 'Daftar item',
  favorites: 'Item favorit',
  archived: 'Item arsip',
  trash: 'Sampah',
};

const SORT_LABELS = {
  newest: 'Terbaru',
  oldest: 'Terlama',
  title: 'Judul A–Z',
  updated: 'Terakhir diperbarui',
};

export function filterByTagFromCard(tag) {
  if (state.filters.tag.toLowerCase() !== tag.toLowerCase()) {
    state.filters.tag = tag;
    applyFiltersNow();
  }

  focusTagFilterTrigger();
}

function hasActiveFilters() {
  const { search, type, tag, view, sort } = state.filters;
  return Boolean(
    search || type || tag || view !== 'active' || sort !== 'newest',
  );
}

function getSheetActiveFilterCount() {
  const { type, tag, sort } = state.filters;
  return [Boolean(type), Boolean(tag), sort !== 'newest'].filter(Boolean)
    .length;
}

function focusTagFilterTrigger() {
  const target =
    tagFilterButton.getClientRects().length > 0
      ? tagFilterButton
      : filterSheetButton;
  target.focus();
}

function focusTypeFilterControl() {
  const visibleInput = typeFilterInputs.find(
    (input) => input.checked && input.getClientRects().length > 0,
  );
  (visibleInput ?? filterSheetButton).focus();
}

function focusSortFilterControl() {
  const target =
    sortFilter.getClientRects().length > 0 ? sortFilter : filterSheetButton;
  target.focus();
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');
  const view = params.get('view');
  const sort = params.get('sort');

  return {
    search: (params.get('q') ?? '').trim(),
    type: type === 'bookmark' || type === 'snippet' ? type : '',
    tag: cleanTag(params.get('tag') ?? ''),
    view: Object.hasOwn(VIEW_LABELS, view) ? view : 'active',
    sort: Object.hasOwn(SORT_LABELS, sort) ? sort : 'newest',
  };
}

function syncUrl() {
  const params = new URLSearchParams();
  const search = state.filters.search.trim();

  if (search) params.set('q', search);
  if (state.filters.type) params.set('type', state.filters.type);
  if (state.filters.tag) params.set('tag', state.filters.tag);
  if (state.filters.view !== 'active') {
    params.set('view', state.filters.view);
  }
  if (state.filters.sort !== 'newest') {
    params.set('sort', state.filters.sort);
  }

  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, '', nextUrl);
  }
}

function updateSearchClearButton() {
  searchClear.hidden = searchInput.value.length === 0;
}

function updateTagFilterButton() {
  const tag = state.filters.tag;

  tagFilterButtonLabel.textContent = tag ? `#${tag}` : 'Tag';
  tagFilterButton.classList.toggle('is-active', Boolean(tag));
  tagFilterButton.setAttribute(
    'aria-label',
    tag ? `Filter tag: #${tag}` : 'Filter tag',
  );
}

function updateFilterSheetButton() {
  const count = getSheetActiveFilterCount();

  filterSheetCount.textContent = String(count);
  filterSheetCount.hidden = count === 0;
  filterSheetButton.classList.toggle('is-active', count > 0);
  filterSheetButton.setAttribute(
    'aria-label',
    count > 0 ? `Filter, ${count} filter aktif` : 'Filter',
  );
}

function createFilterChip(label, removeLabel, onRemove) {
  const chip = document.createElement('span');
  chip.className = 'filter-chip';

  const labelElement = document.createElement('span');
  labelElement.className = 'filter-chip-label';
  labelElement.textContent = label;

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'filter-chip-remove';
  removeButton.setAttribute('aria-label', removeLabel);
  removeButton.append(createIcon('x'));
  removeButton.addEventListener('click', onRemove);

  chip.append(labelElement, removeButton);
  return chip;
}

function renderActiveFilterChips() {
  filterChips.replaceChildren();

  const { search, type, tag, view, sort } = state.filters;

  if (search) {
    filterChips.append(
      createFilterChip(`Cari: "${search}"`, 'Hapus filter pencarian', () => {
        searchInput.value = '';
        state.filters.search = '';
        applyFiltersNow();
        searchInput.focus();
      }),
    );
  }

  if (type) {
    const label = type === 'bookmark' ? 'Bookmark' : 'Snippet';
    filterChips.append(
      createFilterChip(`Tipe: ${label}`, 'Hapus filter tipe', () => {
        state.filters.type = '';
        syncTypeFilterControls();
        applyFiltersNow();
        focusTypeFilterControl();
      }),
    );
  }

  if (tag) {
    filterChips.append(
      createFilterChip(`Tag: #${tag}`, 'Hapus filter tag', () => {
        state.filters.tag = '';
        applyFiltersNow();
        focusTagFilterTrigger();
      }),
    );
  }

  if (view !== 'active') {
    filterChips.append(
      createFilterChip(
        `Tampilan: ${VIEW_LABELS[view]}`,
        'Kembali ke tampilan aktif',
        () => {
          state.filters.view = 'active';
          syncViewFilterControls();
          applyFiltersNow();
          viewFilterInputs.find((input) => input.checked)?.focus();
        },
      ),
    );
  }

  if (sort !== 'newest') {
    filterChips.append(
      createFilterChip(
        `Urutan: ${SORT_LABELS[sort]}`,
        'Kembalikan urutan ke terbaru',
        () => {
          state.filters.sort = 'newest';
          syncSortFilterControl();
          applyFiltersNow();
          focusSortFilterControl();
        },
      ),
    );
  }

  activeFilters.hidden = !hasActiveFilters();
}

function syncTypeFilterControls() {
  [...typeFilterInputs, ...sheetTypeFilterInputs].forEach((input) => {
    input.checked = input.value === state.filters.type;
  });
}

function syncViewFilterControls() {
  viewFilterInputs.forEach((input) => {
    input.checked = input.value === state.filters.view;
  });
}

function syncSortFilterControl() {
  sortFilter.value = state.filters.sort;
  sheetSortFilter.value = state.filters.sort;
}

export function syncViewHeading() {
  const heading = VIEW_HEADINGS[state.filters.view] ?? VIEW_HEADINGS.active;

  if (itemsHeading.textContent !== heading) {
    itemsHeading.textContent = heading;
  }
}

function updateFilterUi() {
  updateSearchClearButton();
  updateTagFilterButton();
  updateFilterSheetButton();
  renderSheetTagOptions();
  renderActiveFilterChips();
  syncViewHeading();
}

function syncFilterControls() {
  searchInput.value = state.filters.search;
  syncTypeFilterControls();
  syncViewFilterControls();
  syncSortFilterControl();
  updateFilterUi();
}

function applyFiltersNow() {
  window.clearTimeout(searchTimer);
  updateFilterUi();
  syncUrl();
  fetchItems();
}

export function setView(view) {
  if (!Object.hasOwn(VIEW_LABELS, view)) return;

  state.filters.view = view;
  syncViewFilterControls();
  applyFiltersNow();
}

// Helper bersama untuk kontrol filter desktop (sidebar) dan bottom sheet mobile.
export function setTypeFilter(value) {
  const next = value === 'bookmark' || value === 'snippet' ? value : '';

  if (state.filters.type !== next) {
    state.filters.type = next;
    applyFiltersNow();
  }

  syncTypeFilterControls();
}

export function setSortFilter(value) {
  const next = Object.hasOwn(SORT_LABELS, value) ? value : 'newest';

  if (state.filters.sort !== next) {
    state.filters.sort = next;
    applyFiltersNow();
  }

  syncSortFilterControl();
}

export function setTagFilter(tag) {
  const next = cleanTag(tag ?? '');

  if (state.filters.tag.toLowerCase() !== next.toLowerCase()) {
    state.filters.tag = next;
    applyFiltersNow();
    return;
  }

  updateTagFilterButton();
  renderSheetTagOptions();
}

// Reset filter untuk transisi akun tanpa memicu request data baru.
export function resetFiltersForSession() {
  window.clearTimeout(searchTimer);
  searchTimer = undefined;
  closeTagPopover();
  resetFiltersState();
  tagPopoverSearch.value = '';
  tagOptions.replaceChildren();
  tagPopoverEmpty.textContent = '';
  tagPopoverEmpty.hidden = true;
  tagPopoverSearchWrap.hidden = true;
  syncFilterControls();
}

export function applyFiltersFromUrl() {
  window.clearTimeout(searchTimer);
  state.filters = readFiltersFromUrl();
  closeTagPopover();
  syncFilterControls();
  syncUrl();
  fetchItems();
}

// Tag filter popover
function getTagOptions() {
  const options = state.tagCounts.map(({ tag, count }) => ({ tag, count }));

  if (
    state.filters.tag &&
    !options.some(
      (option) => option.tag.toLowerCase() === state.filters.tag.toLowerCase(),
    )
  ) {
    options.push({ tag: state.filters.tag, count: 0 });
  }

  return options;
}

function createTagOptionButton(
  label,
  count,
  pressed,
  onClick,
  tagValue = null,
) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tag-option';
  button.setAttribute('aria-pressed', String(pressed));

  if (tagValue !== null) {
    button.dataset.tag = tagValue;
  }

  if (count !== null) {
    button.setAttribute('aria-label', `${label}, ${count} item`);
  }

  const labelElement = document.createElement('span');
  labelElement.className = 'tag-option-label';
  labelElement.textContent = label;
  button.append(labelElement);

  if (count !== null) {
    const countElement = document.createElement('span');
    countElement.className = 'tag-option-count';
    countElement.textContent = String(count);
    button.append(countElement);
  }

  button.addEventListener('click', onClick);
  return button;
}

function renderTagOptions() {
  const query = tagPopoverSearch.value.trim().toLowerCase();
  const options = getTagOptions();
  const hasTags = options.length > 0;

  tagPopoverSearchWrap.hidden = !hasTags;
  tagOptions.replaceChildren();
  tagPopoverEmpty.hidden = true;

  if (!hasTags) {
    tagPopoverEmpty.textContent =
      state.tagMetaStatus === 'error'
        ? 'Daftar tag belum bisa dimuat.'
        : state.tagMetaStatus === 'loading'
          ? 'Memuat tag…'
          : 'Belum ada tag tersimpan.';
    tagPopoverEmpty.hidden = false;
    return;
  }

  if (!query) {
    tagOptions.append(
      createTagOptionButton('Semua tag', null, !state.filters.tag, () => {
        selectTagFilter('');
      }),
    );
  }

  const filteredOptions = query
    ? options.filter((option) => option.tag.toLowerCase().includes(query))
    : options;

  if (filteredOptions.length === 0) {
    tagPopoverEmpty.textContent = 'Tidak ada tag yang cocok.';
    tagPopoverEmpty.hidden = false;
    return;
  }

  filteredOptions.forEach(({ tag, count }) => {
    const isActive = state.filters.tag.toLowerCase() === tag.toLowerCase();
    tagOptions.append(
      createTagOptionButton(
        `#${tag}`,
        count,
        isActive,
        () => {
          selectTagFilter(tag);
        },
        tag,
      ),
    );
  });
}

function renderSheetTagOptions() {
  const activeElement = document.activeElement;
  const focusedTag =
    activeElement instanceof HTMLElement && sheetTagOptions.contains(activeElement)
      ? (activeElement.dataset.tag ?? null)
      : null;

  const options = getTagOptions();
  sheetTagOptions.replaceChildren();

  if (options.length === 0) {
    sheetTagEmpty.textContent =
      state.tagMetaStatus === 'error'
        ? 'Daftar tag belum bisa dimuat.'
        : state.tagMetaStatus === 'loading'
          ? 'Memuat tag…'
          : 'Belum ada tag tersimpan.';
    sheetTagEmpty.hidden = false;
    sheetTagOptions.hidden = true;
    return;
  }

  sheetTagEmpty.hidden = true;
  sheetTagOptions.hidden = false;
  sheetTagOptions.append(
    createTagOptionButton(
      'Semua tag',
      null,
      !state.filters.tag,
      () => {
        setTagFilter('');
      },
      '',
    ),
  );

  options.forEach(({ tag, count }) => {
    const isActive = state.filters.tag.toLowerCase() === tag.toLowerCase();
    sheetTagOptions.append(
      createTagOptionButton(
        `#${tag}`,
        count,
        isActive,
        () => {
          setTagFilter(tag);
        },
        tag,
      ),
    );
  });

  if (focusedTag !== null) {
    const nextFocus = Array.from(
      sheetTagOptions.querySelectorAll('[data-tag]'),
    ).find((button) => button.dataset.tag === focusedTag);
    nextFocus?.focus();
  }
}

export function openTagPopover() {
  tagPopoverSearch.value = '';
  renderTagOptions();
  tagPopover.hidden = false;
  tagFilterButton.setAttribute('aria-expanded', 'true');

  if (state.tagMetaStatus === 'error') {
    onRequestTagRefresh?.();
  }

  if (!tagPopoverSearchWrap.hidden) {
    tagPopoverSearch.focus();
  } else {
    tagPopoverClose.focus();
  }
}

export function closeTagPopover({ restoreFocus = false } = {}) {
  if (tagPopover.hidden) return;

  tagPopover.hidden = true;
  tagFilterButton.setAttribute('aria-expanded', 'false');
  tagPopoverSearch.value = '';

  if (restoreFocus) {
    tagFilterButton.focus();
  }
}

function selectTagFilter(tag) {
  setTagFilter(tag);
  closeTagPopover({ restoreFocus: true });
}

export function resetFilters({ focusSearch = false } = {}) {
  resetFiltersState();
  syncFilterControls();
  applyFiltersNow();

  if (focusSearch) {
    searchInput.focus();
  }
}

export function refreshTagPopoverOptions() {
  if (!tagPopover.hidden) {
    renderTagOptions();
  }
  renderSheetTagOptions();
}

export function applyTagChangeToActiveFilter(oldTag, newTag) {
  const activeTag = state.filters.tag;
  if (
    !activeTag ||
    typeof oldTag !== 'string' ||
    activeTag.toLowerCase() !== oldTag.toLowerCase()
  ) {
    return false;
  }

  state.filters.tag = newTag;
  updateFilterUi();
  syncUrl();
  return true;
}

export function initFilters({ onRequestTagRefresh: handler } = {}) {
  onRequestTagRefresh = handler ?? null;

  searchInput.addEventListener('input', () => {
    state.filters.search = searchInput.value.trim();
    updateSearchClearButton();
    renderActiveFilterChips();

    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      syncUrl();
      fetchItems();
    }, 300);
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.filters.search = '';
    applyFiltersNow();
    searchInput.focus();
  });

  typeFilterInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;

      setTypeFilter(input.value);
    });
  });

  sheetTypeFilterInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;

      setTypeFilter(input.value);
    });
  });

  viewFilterInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;

      state.filters.view = input.value;
      applyFiltersNow();
    });
  });

  sortFilter.addEventListener('change', () => {
    setSortFilter(sortFilter.value);
  });

  sheetSortFilter.addEventListener('change', () => {
    setSortFilter(sheetSortFilter.value);
  });

  tagFilterButton.addEventListener('click', () => {
    if (tagPopover.hidden) {
      openTagPopover();
    } else {
      closeTagPopover();
    }
  });

  tagPopoverClose.addEventListener('click', () => {
    closeTagPopover({ restoreFocus: true });
  });

  tagPopoverSearch.addEventListener('input', () => {
    renderTagOptions();
  });

  tagFilter.addEventListener('focusout', (event) => {
    if (
      !tagPopover.hidden &&
      event.relatedTarget instanceof Element &&
      !tagFilter.contains(event.relatedTarget)
    ) {
      closeTagPopover();
    }
  });

  document.addEventListener('click', (event) => {
    if (
      !tagPopover.hidden &&
      event.target instanceof Node &&
      !tagFilter.contains(event.target) &&
      !(
        event.target instanceof Element &&
        event.target.closest('dialog[open]')
      )
    ) {
      closeTagPopover();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !tagPopover.hidden) {
      event.preventDefault();
      closeTagPopover({ restoreFocus: true });
    }
  });

  resetFiltersButton.addEventListener('click', () => {
    resetFilters({ focusSearch: true });
  });

  window.addEventListener('popstate', applyFiltersFromUrl);
}
