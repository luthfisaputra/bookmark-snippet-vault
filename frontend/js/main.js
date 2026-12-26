import {
  codeError,
  codeInput,
  deleteCancel,
  deleteConfirm,
  deleteConfirmLabel,
  deleteDialog,
  deleteDialogMessage,
  deleteError,
  discardCancel,
  discardConfirm,
  discardPrompt,
  fieldCode,
  fieldUrl,
  formError,
  initDom,
  itemCancel,
  itemDialog,
  itemDialogClose,
  itemForm,
  itemFormHeading,
  itemFormSubtitle,
  itemSubmit,
  openAddItemButton,
  tagChips,
  tagInput,
  tagInputWrap,
  tagSuggestions,
  tagSuggestionsList,
  titleError,
  titleFetchButton,
  titleFetchError,
  titleFetchStatus,
  titleInput,
  toastRegion,
  typeInputs,
  urlError,
  urlInput,
} from './dom.js';
import { state } from './state.js';
import { cleanTag } from './utils.js';
import { createItem, deleteItem, updateItem } from './api.js';
import { initTheme, initThemeControls } from './theme.js';
import { createIcon, showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { getLinkPreview } from './preview.js';
import { fetchItems, focusItemsHeading, initItems } from './items.js';
import {
  applyFiltersFromUrl,
  filterByTagFromCard,
  initFilters,
  refreshTagPopoverOptions,
  resetFilters,
} from './filters.js';
import { initTags, refreshTagMeta } from './tags.js';

let lastFormField = null;

// Form validation
function showFieldError(input, errorElement, message) {
  input.setAttribute('aria-invalid', 'true');
  errorElement.textContent = message;
  errorElement.hidden = false;
}

function clearFieldError(input, errorElement) {
  input.removeAttribute('aria-invalid');
  errorElement.textContent = '';
  errorElement.hidden = true;
}

function clearFormError() {
  formError.textContent = '';
  formError.hidden = true;
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
  formError.scrollIntoView({ block: 'nearest' });
}

function clearAllValidation() {
  clearFieldError(titleInput, titleError);
  clearFieldError(urlInput, urlError);
  clearFieldError(codeInput, codeError);
  clearFormError();
}

function getSelectedType() {
  return typeInputs.find((input) => input.checked)?.value ?? 'bookmark';
}

function syncTypeFields() {
  const type = getSelectedType();
  const isSnippet = type === 'snippet';

  fieldUrl.hidden = isSnippet;
  fieldCode.hidden = !isSnippet;
  urlInput.disabled = isSnippet;
  codeInput.disabled = !isSnippet;
  state.activeType = type;
}

function handleTypeChange() {
  const nextType = getSelectedType();

  if (nextType !== state.activeType) {
    const previousInput = state.activeType === 'snippet' ? codeInput : urlInput;
    const nextInput = nextType === 'snippet' ? codeInput : urlInput;

    if (previousInput.value.trim() && !nextInput.value.trim()) {
      nextInput.value = previousInput.value;
    }

    clearFieldError(urlInput, urlError);
    clearFieldError(codeInput, codeError);
    clearFormError();
  }

  syncTypeFields();
  handleBookmarkAutofillInput();
}

function validateForm() {
  clearAllValidation();
  let firstInvalid = null;

  const title = titleInput.value.trim();

  if (!title) {
    showFieldError(titleInput, titleError, 'Judul wajib diisi.');
    firstInvalid ??= titleInput;
  } else if (title.length > 150) {
    showFieldError(titleInput, titleError, 'Judul maksimal 150 karakter.');
    firstInvalid ??= titleInput;
  }

  const type = getSelectedType();
  let content = '';

  if (type === 'bookmark') {
    const value = urlInput.value.trim();

    if (!value) {
      showFieldError(urlInput, urlError, 'URL wajib diisi.');
      firstInvalid ??= urlInput;
    } else {
      let parsedUrl = null;

      try {
        parsedUrl = new URL(value);
      } catch {
        parsedUrl = null;
      }

      if (!parsedUrl || !['http:', 'https:'].includes(parsedUrl.protocol)) {
        showFieldError(
          urlInput,
          urlError,
          'Masukkan URL yang valid dan diawali http:// atau https://.',
        );
        firstInvalid ??= urlInput;
      } else {
        content = value;
      }
    }
  } else {
    const value = codeInput.value;

    if (!value.trim()) {
      showFieldError(codeInput, codeError, 'Kode wajib diisi.');
      firstInvalid ??= codeInput;
    } else {
      content = value;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return null;
  }

  return {
    title,
    type,
    content,
    tags: state.tags.join(', '),
  };
}

// Tags
function addTagsFromText(rawText) {
  const newTags = rawText.split(',').map(cleanTag).filter(Boolean);
  let changed = false;

  newTags.forEach((tag) => {
    const exists = state.tags.some(
      (existing) => existing.toLowerCase() === tag.toLowerCase(),
    );

    if (!exists) {
      state.tags.push(tag);
      changed = true;
    }
  });

  if (changed) {
    renderTagChips();
  }

  renderTagSuggestions();
}

function commitTagInput() {
  if (!tagInput.value.trim()) return;

  addTagsFromText(tagInput.value);
  tagInput.value = '';
  renderTagSuggestions();
}

function renderTagChips() {
  tagChips.replaceChildren();

  state.tags.forEach((tag, index) => {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';

    const label = document.createElement('span');
    label.textContent = `#${tag}`;

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'tag-chip-remove';
    removeButton.setAttribute('aria-label', `Hapus tag ${tag}`);
    removeButton.append(createIcon('x'));
    removeButton.addEventListener('click', () => {
      state.tags.splice(index, 1);
      renderTagChips();
      renderTagSuggestions();
      tagInput.focus();
    });

    chip.append(label, removeButton);
    tagChips.append(chip);
  });
}

function renderTagSuggestions() {
  const query = cleanTag(tagInput.value).toLowerCase();
  const activeTags = new Set(state.tags.map((tag) => tag.toLowerCase()));
  const suggestions = state.knownTags.filter(
    (tag) =>
      !activeTags.has(tag.toLowerCase()) &&
      (!query || tag.toLowerCase().includes(query)),
  );

  tagSuggestionsList.replaceChildren();

  if (suggestions.length === 0) {
    tagSuggestions.hidden = true;
    return;
  }

  suggestions.forEach((tag) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tag-suggestion';
    button.textContent = `#${tag}`;

    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      addTagsFromText(tag);
      tagInput.value = '';
      renderTagSuggestions();
      tagInput.focus();
    });

    tagSuggestionsList.append(button);
  });

  tagSuggestions.hidden = false;
}

// Judul otomatis dari link
function getValidBookmarkUrl(rawValue) {
  const value = String(rawValue ?? '').trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return value;
  } catch {
    return null;
  }
}

function clearTitleFetchFeedback() {
  titleFetchStatus.hidden = true;
  titleFetchStatus.textContent = '';
  titleFetchError.hidden = true;
  titleFetchError.textContent = '';
}

function showTitleFetchLoading() {
  titleFetchError.hidden = true;
  titleFetchError.textContent = '';
  titleFetchStatus.textContent = 'Mengambil judul…';
  titleFetchStatus.hidden = false;
}

function showTitleFetchError(message) {
  titleFetchStatus.hidden = true;
  titleFetchStatus.textContent = '';
  titleFetchError.textContent = message;
  titleFetchError.hidden = false;
}

function updateTitleFetchButton() {
  const isEdit = state.editingItemId !== null;
  const isBookmark = getSelectedType() === 'bookmark';
  const visible = isEdit && isBookmark;

  titleFetchButton.hidden = !visible;
  titleFetchButton.disabled = visible && state.titleFetchPending;

  if (state.titleFetchPending) {
    titleFetchButton.setAttribute('aria-busy', 'true');
  } else {
    titleFetchButton.removeAttribute('aria-busy');
  }
}

function invalidateTitleFetch() {
  state.titleFetchRequestId += 1;

  if (state.titleFetchTimer !== null) {
    window.clearTimeout(state.titleFetchTimer);
    state.titleFetchTimer = null;
  }

  state.titleFetchPending = false;
  clearTitleFetchFeedback();
  updateTitleFetchButton();
}

function canAutoFillTitle() {
  if (state.titleManual) return false;

  const currentTitle = titleInput.value;
  if (!currentTitle.trim()) return true;

  return state.autoFilledTitle !== null && currentTitle === state.autoFilledTitle;
}

async function fetchTitleFromLink({ explicit = false } = {}) {
  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;

  const url = getValidBookmarkUrl(urlInput.value);

  if (!url) {
    if (explicit) {
      showTitleFetchError(
        'Isi URL yang valid terlebih dahulu untuk mengambil judul.',
      );
    }
    return;
  }

  if (!explicit && state.editingItemId !== null) return;

  const requestId = ++state.titleFetchRequestId;
  state.titleFetchPending = true;
  updateTitleFetchButton();
  showTitleFetchLoading();

  const result = await getLinkPreview(url, { retryFailed: explicit });

  if (requestId !== state.titleFetchRequestId) return;
  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;
  if (getValidBookmarkUrl(urlInput.value) !== url) return;

  state.titleFetchPending = false;
  updateTitleFetchButton();

  if (!result.ok) {
    showTitleFetchError(
      'Judul tidak dapat diambil otomatis. Isi judul secara manual.',
    );
    return;
  }

  const fetchedTitle = String(result.data.title ?? '')
    .trim()
    .slice(0, 150);

  if (!fetchedTitle) {
    showTitleFetchError('Judul tidak ditemukan. Isi judul secara manual.');
    return;
  }

  if (!explicit && !canAutoFillTitle()) {
    clearTitleFetchFeedback();
    return;
  }

  titleInput.value = fetchedTitle;
  state.autoFilledTitle = explicit ? null : fetchedTitle;
  state.titleManual = explicit;
  clearFieldError(titleInput, titleError);
  clearTitleFetchFeedback();
  clearFormError();
}

function handleBookmarkAutofillInput() {
  invalidateTitleFetch();

  if (!itemDialog.open || getSelectedType() !== 'bookmark') return;
  if (state.editingItemId !== null) return;

  const url = getValidBookmarkUrl(urlInput.value);
  if (!url) return;

  state.titleFetchTimer = window.setTimeout(() => {
    state.titleFetchTimer = null;
    fetchTitleFromLink({ explicit: false });
  }, 350);
}

// Add / edit dialog
function setFormMode(isEdit) {
  itemFormHeading.textContent = isEdit ? 'Edit item' : 'Tambah item';
  itemFormSubtitle.textContent = isEdit
    ? 'Perbarui detail item yang sudah tersimpan.'
    : 'Simpan bookmark atau potongan kode ke vault.';
  itemSubmit.textContent = isEdit ? 'Simpan perubahan' : 'Tambahkan item';
  updateTitleFetchButton();
}

function getFormSnapshot() {
  const type = getSelectedType();
  const content = type === 'snippet' ? codeInput.value : urlInput.value;

  return JSON.stringify({
    title: titleInput.value,
    type,
    content,
    tags: state.tags,
    pendingTag: tagInput.value.trim(),
  });
}

function isFormDirty() {
  return (
    state.initialFormSnapshot !== null &&
    getFormSnapshot() !== state.initialFormSnapshot
  );
}

function hideDiscardPrompt({ restoreFocus = false } = {}) {
  if (discardPrompt.hidden) return;

  discardPrompt.hidden = true;

  if (restoreFocus) {
    const target =
      lastFormField instanceof HTMLElement &&
      itemDialog.contains(lastFormField) &&
      !lastFormField.disabled
        ? lastFormField
        : titleInput;
    target.focus();
  }
}

function showDiscardPrompt() {
  if (!discardPrompt.hidden) return;

  discardPrompt.hidden = false;
  discardCancel.focus();
}

function resetFormState() {
  state.editingItemId = null;
  state.initialFormSnapshot = null;
  state.tags = [];
  state.activeType = 'bookmark';
  state.titleManual = false;
  state.autoFilledTitle = null;
  lastFormField = titleInput;

  invalidateTitleFetch();
  hideDiscardPrompt();

  itemForm.reset();
  urlInput.value = '';
  codeInput.value = '';
  tagInput.value = '';

  clearAllValidation();
  setFormMode(false);
  syncTypeFields();
  updateTitleFetchButton();
  renderTagChips();
  renderTagSuggestions();
}

function openAddDialog() {
  if (itemDialog.open) return;

  resetFormState();
  state.initialFormSnapshot = getFormSnapshot();
  itemDialog.showModal();
  titleInput.focus();
}

function startEditingItem(item) {
  if (itemDialog.open) return;

  state.editingItemId = item.id;
  state.titleManual = false;
  state.autoFilledTitle = null;
  state.tags = Array.isArray(item.tags)
    ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim())
    : [];
  state.activeType = item.type === 'snippet' ? 'snippet' : 'bookmark';

  invalidateTitleFetch();
  itemForm.reset();
  clearAllValidation();
  hideDiscardPrompt();
  setFormMode(true);

  titleInput.value = item.title ?? '';
  typeInputs.forEach((input) => {
    input.checked = input.value === state.activeType;
  });

  if (state.activeType === 'snippet') {
    codeInput.value = item.content ?? '';
    urlInput.value = '';
  } else {
    urlInput.value = item.content ?? '';
    codeInput.value = '';
  }

  tagInput.value = '';
  syncTypeFields();
  updateTitleFetchButton();
  renderTagChips();
  renderTagSuggestions();

  state.initialFormSnapshot = getFormSnapshot();
  lastFormField = titleInput;
  itemDialog.showModal();
  titleInput.focus();
}

function closeItemDialog() {
  if (itemDialog.open) {
    itemDialog.close();
  }
}

function requestCloseItemDialog() {
  if (state.isSaving) return;

  if (isFormDirty()) {
    showDiscardPrompt();
    return;
  }

  closeItemDialog();
}

async function saveItem(event) {
  event.preventDefault();

  if (state.isSaving) return;

  hideDiscardPrompt();
  commitTagInput();
  const item = validateForm();

  if (!item) return;

  const isEdit = state.editingItemId !== null;

  state.isSaving = true;
  itemSubmit.disabled = true;
  itemCancel.disabled = true;
  itemDialogClose.disabled = true;
  itemSubmit.textContent = 'Menyimpan…';
  clearFormError();

  try {
    if (isEdit) {
      await updateItem(state.editingItemId, item);
    } else {
      await createItem(item);
    }

    itemDialog.close();
    resetFormState();
    showToast(
      isEdit ? 'Item berhasil diperbarui.' : 'Item berhasil ditambahkan.',
    );
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (error instanceof TypeError) {
      showFormError(
        'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.',
      );
    } else {
      showFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan item.',
      );
    }
  } finally {
    state.isSaving = false;
    itemSubmit.disabled = false;
    itemCancel.disabled = false;
    itemDialogClose.disabled = false;
    itemSubmit.textContent =
      state.editingItemId !== null ? 'Simpan perubahan' : 'Tambahkan item';
  }
}

function setDeleteDialogBusy(isBusy) {
  deleteConfirm.disabled = isBusy;
  deleteCancel.disabled = isBusy;
  deleteConfirmLabel.textContent = isBusy ? 'Menghapus…' : 'Hapus item';

  if (isBusy) {
    deleteDialog.setAttribute('aria-busy', 'true');
  } else {
    deleteDialog.removeAttribute('aria-busy');
  }
}

function openDeleteDialog(item) {
  if (deleteDialog.open) return;

  state.pendingDeleteItem = item;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteDialogMessage.textContent = `Item "${item.title}" akan dihapus dari vault.`;
  deleteDialog.showModal();
  deleteCancel.focus();
}

function closeDeleteDialog() {
  if (!deleteDialog.open || state.isDeleting) return;
  deleteDialog.close();
}

async function confirmDeleteItem() {
  const item = state.pendingDeleteItem;
  if (!item || state.isDeleting) return;

  state.isDeleting = true;
  setDeleteDialogBusy(true);
  deleteError.textContent = '';
  deleteError.hidden = true;

  let showInlineError = false;

  try {
    await deleteItem(item.id);

    state.pendingDeleteItem = null;
    deleteDialog.close();
    showToast('Item berhasil dihapus.');
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (error?.status === 404) {
      state.pendingDeleteItem = null;
      deleteDialog.close();
      showToast(error.message, 'error');
      fetchItems();
      refreshTagMeta();
      focusItemsHeading();
    } else {
      showInlineError = true;
      deleteError.textContent =
        error instanceof TypeError
          ? 'Tidak dapat terhubung ke server. Pastikan backend berjalan lalu coba lagi.'
          : error instanceof Error
            ? error.message
            : 'Gagal menghapus item.';
      deleteError.hidden = false;
    }
  } finally {
    state.isDeleting = false;
    setDeleteDialogBusy(false);

    if (showInlineError && deleteDialog.open) {
      deleteCancel.focus();
    }
  }
}

// Event listeners & app initialization
function initApp() {
  initDom();
  lastFormField = titleInput;

  initItems({
    onTagSelect: filterByTagFromCard,
    onEditItem: startEditingItem,
    onDeleteItem: openDeleteDialog,
    onOpenAddItem: openAddDialog,
    onResetFilters: () => {
      resetFilters({ focusSearch: true });
    },
  });

  initTags({
    onTagMetaChange: (status) => {
      if (status === 'ready') {
        renderTagSuggestions();
      }
      refreshTagPopoverOptions();
    },
  });

  initFilters({ onRequestTagRefresh: refreshTagMeta });

openAddItemButton.addEventListener('click', openAddDialog);
itemDialogClose.addEventListener('click', requestCloseItemDialog);
itemCancel.addEventListener('click', requestCloseItemDialog);
discardCancel.addEventListener('click', () => {
  hideDiscardPrompt({ restoreFocus: true });
});
discardConfirm.addEventListener('click', () => {
  if (state.isSaving) return;
  hideDiscardPrompt();
  closeItemDialog();
});

deleteCancel.addEventListener('click', closeDeleteDialog);
deleteConfirm.addEventListener('click', confirmDeleteItem);

addBackdropClose(itemDialog, requestCloseItemDialog);
addBackdropClose(deleteDialog, closeDeleteDialog);

itemDialog.addEventListener('keydown', (event) => {
  trapDialogFocus(itemDialog, event);
});
deleteDialog.addEventListener('keydown', (event) => {
  trapDialogFocus(deleteDialog, event);
});

itemForm.addEventListener('submit', saveItem);
typeInputs.forEach((input) => {
  input.addEventListener('change', handleTypeChange);
});

itemForm.addEventListener('focusin', (event) => {
  if (
    event.target instanceof HTMLElement &&
    event.target.matches('input:not([type="radio"]), textarea')
  ) {
    lastFormField = event.target;
  }
});

titleInput.addEventListener('input', () => {
  state.titleManual = true;
  state.autoFilledTitle = null;
  if (state.titleFetchPending || state.titleFetchTimer !== null) {
    invalidateTitleFetch();
  }
  clearFieldError(titleInput, titleError);
});
urlInput.addEventListener('input', () => {
  clearFieldError(urlInput, urlError);
  handleBookmarkAutofillInput();
});
titleFetchButton.addEventListener('click', () => {
  if (state.titleFetchPending) return;
  fetchTitleFromLink({ explicit: true });
});
codeInput.addEventListener('input', () => {
  clearFieldError(codeInput, codeError);
});
itemForm.addEventListener('input', () => {
  clearFormError();
  hideDiscardPrompt();
});

itemForm.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    itemForm.requestSubmit();
  }
});

itemDialog.addEventListener('cancel', (event) => {
  if (state.isSaving) {
    event.preventDefault();
    return;
  }

  if (!discardPrompt.hidden) {
    event.preventDefault();
    hideDiscardPrompt({ restoreFocus: true });
    return;
  }

  if (isFormDirty()) {
    event.preventDefault();
    showDiscardPrompt();
  }
});

itemDialog.addEventListener('close', () => {
  if (!itemDialog.open) {
    resetFormState();
  }
});

deleteDialog.addEventListener('cancel', (event) => {
  if (state.isDeleting) {
    event.preventDefault();
  }
});

deleteDialog.addEventListener('close', () => {
  state.pendingDeleteItem = null;
  state.isDeleting = false;
  deleteError.textContent = '';
  deleteError.hidden = true;
  deleteConfirm.disabled = false;
  deleteCancel.disabled = false;
  deleteConfirmLabel.textContent = 'Hapus item';
  deleteDialog.removeAttribute('aria-busy');
});

tagInputWrap.addEventListener('click', (event) => {
  if (event.target.closest('button')) return;
  tagInput.focus();
});

tagInput.addEventListener('keydown', (event) => {
  if (event.isComposing) return;

  if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    commitTagInput();
    return;
  }

  if (
    event.key === 'Backspace' &&
    tagInput.value === '' &&
    state.tags.length > 0
  ) {
    event.preventDefault();
    state.tags.pop();
    renderTagChips();
    renderTagSuggestions();
  }
});

tagInput.addEventListener('input', () => {
  if (tagInput.value.includes(',')) {
    const parts = tagInput.value.split(',');
    const remainder = parts.pop() ?? '';
    addTagsFromText(parts.join(','));
    tagInput.value = remainder.trimStart();
  }

  renderTagSuggestions();
});

tagInput.addEventListener('blur', (event) => {
  if (
    event.relatedTarget instanceof Element &&
    event.relatedTarget.closest('#tag-suggestions')
  ) {
    return;
  }

  commitTagInput();
});

  initTheme();
  initThemeControls();
  applyFiltersFromUrl();
  refreshTagMeta();
}

initApp();
