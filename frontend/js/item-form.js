import {
  codeError,
  codeInput,
  discardCancel,
  discardConfirm,
  discardPrompt,
  fieldCode,
  fieldLanguage,
  fieldNotes,
  fieldUrl,
  formError,
  itemCancel,
  itemDialog,
  itemDialogClose,
  itemForm,
  itemFormHeading,
  itemFormSubtitle,
  itemSubmit,
  languageCounter,
  languageInput,
  notesCounter,
  notesInput,
  openAddItemButton,
  openAddMobileButton,
  tagChips,
  tagInput,
  tagInputWrap,
  tagSuggestions,
  tagSuggestionsList,
  titleCounter,
  titleError,
  titleInput,
  typeInputs,
  urlError,
  urlInput,
} from './dom.js';
import { state } from './state.js';
import { cleanTag } from './utils.js';
import { createItem, updateItem } from './api.js';
import { createIcon, showToast } from './ui.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';
import { fetchItems, focusItemsHeading } from './items.js';
import { refreshTagMeta } from './tags.js';

const TITLE_MAX_LENGTH = 150;
const NOTES_MAX_LENGTH = 1000;
const LANGUAGE_MAX_LENGTH = 30;
const COUNTER_NEAR_RATIO = 0.9;

let lastFormField = null;
let hooks = {
  onTypeChange: null,
  onInvalidateTitleFetch: null,
  onSyncTitleFetch: null,
};

// Character counters
function countCharacters(value) {
  return value.trim().length;
}

function updateCounter(input, counter, maxLength) {
  if (!input || !counter) return;

  const count = countCharacters(input.value);
  const text = `${count}/${maxLength}`;

  if (counter.textContent !== text) {
    counter.textContent = text;
  }

  const isOver = count > maxLength;
  const isNear = !isOver && count >= maxLength * COUNTER_NEAR_RATIO;
  counter.classList.toggle('is-over', isOver);
  counter.classList.toggle('is-near', isNear);
}

function syncCounterForInput(input) {
  if (input === titleInput) {
    updateCounter(titleInput, titleCounter, TITLE_MAX_LENGTH);
  } else if (input === notesInput) {
    updateCounter(notesInput, notesCounter, NOTES_MAX_LENGTH);
  } else if (input === languageInput) {
    updateCounter(languageInput, languageCounter, LANGUAGE_MAX_LENGTH);
  }
}

function syncCharacterCounters() {
  syncCounterForInput(titleInput);
  syncCounterForInput(notesInput);
  syncCounterForInput(languageInput);
}

// Form validation
function showFieldError(input, errorElement, message) {
  input.setAttribute('aria-invalid', 'true');
  errorElement.textContent = message;
  errorElement.hidden = false;
}

export function clearFieldError(input, errorElement) {
  input.removeAttribute('aria-invalid');
  errorElement.textContent = '';
  errorElement.hidden = true;
  // Title autofill changes the value programmatically before clearing the
  // error, so refresh the counter whenever a field error is cleared.
  syncCounterForInput(input);
}

export function clearFormError() {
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

export function getSelectedType() {
  return typeInputs.find((input) => input.checked)?.value ?? 'bookmark';
}

function syncTypeFields() {
  const type = getSelectedType();
  const isSnippet = type === 'snippet';

  fieldUrl.hidden = isSnippet;
  fieldCode.hidden = !isSnippet;
  urlInput.disabled = isSnippet;
  codeInput.disabled = !isSnippet;
  fieldNotes.hidden = isSnippet;
  notesInput.disabled = isSnippet;
  fieldLanguage.hidden = !isSnippet;
  languageInput.disabled = !isSnippet;
  state.activeType = type;
  syncCharacterCounters();
}

function handleTypeChange() {
  const nextType = getSelectedType();

  if (nextType !== state.activeType) {
    const previousInput = state.activeType === 'snippet' ? codeInput : urlInput;
    const nextInput = nextType === 'snippet' ? codeInput : urlInput;

    if (previousInput.value.trim() && !nextInput.value.trim()) {
      nextInput.value = previousInput.value;
    }

    if (nextType === 'snippet') {
      notesInput.value = '';
    } else {
      languageInput.value = '';
    }

    clearFieldError(urlInput, urlError);
    clearFieldError(codeInput, codeError);
    clearFormError();
  }

  syncTypeFields();
  hooks.onTypeChange?.();
}

function validateForm() {
  clearAllValidation();
  let firstInvalid = null;

  const title = titleInput.value.trim();

  if (!title) {
    showFieldError(titleInput, titleError, 'Judul wajib diisi.');
    firstInvalid ??= titleInput;
  } else if (title.length > TITLE_MAX_LENGTH) {
    showFieldError(
      titleInput,
      titleError,
      `Judul maksimal ${TITLE_MAX_LENGTH} karakter.`,
    );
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

  const isSnippet = type === 'snippet';
  const notes = isSnippet ? '' : notesInput.value.trim();
  const language = isSnippet ? languageInput.value.trim() : '';

  return {
    title,
    type,
    content,
    tags: state.tags.join(', '),
    notes: notes || null,
    language: language || null,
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

export function renderTagSuggestions() {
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

// Add / edit dialog
function setFormMode(isEdit) {
  itemFormHeading.textContent = isEdit ? 'Edit item' : 'Tambah item';
  itemFormSubtitle.textContent = isEdit
    ? 'Perbarui detail item yang sudah tersimpan.'
    : 'Simpan bookmark atau potongan kode ke vault.';
  itemSubmit.textContent = isEdit ? 'Simpan perubahan' : 'Tambahkan item';
  hooks.onSyncTitleFetch?.();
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
    notes: notesInput.value,
    language: languageInput.value,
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

  hooks.onInvalidateTitleFetch?.();
  hideDiscardPrompt();

  itemForm.reset();
  urlInput.value = '';
  notesInput.value = '';
  codeInput.value = '';
  languageInput.value = '';
  tagInput.value = '';

  clearAllValidation();
  setFormMode(false);
  syncTypeFields();
  hooks.onSyncTitleFetch?.();
  renderTagChips();
  renderTagSuggestions();
}

// Kosongkan draf form dan dialog tambah/edit saat sesi berakhir.
export function resetItemFormForSession() {
  if (itemDialog.open) {
    itemDialog.close();
  }

  state.isSaving = false;
  itemSubmit.disabled = false;
  itemCancel.disabled = false;
  itemDialogClose.disabled = false;
  resetFormState();
}

export function openAddDialog(prefill = null) {
  if (itemDialog.open) return;

  resetFormState();

  if (prefill && typeof prefill === 'object') {
    const type = prefill.type === 'snippet' ? 'snippet' : 'bookmark';
    typeInputs.forEach((input) => {
      input.checked = input.value === type;
    });
    syncTypeFields();
    hooks.onSyncTitleFetch?.();

    if (typeof prefill.url === 'string' && type === 'bookmark') {
      urlInput.value = prefill.url;
    }

    if (typeof prefill.title === 'string') {
      const trimmedTitle = prefill.title.trim().slice(0, 150);
      if (trimmedTitle) {
        titleInput.value = trimmedTitle;
        state.titleManual = true;
        state.autoFilledTitle = null;
      }
    }
  }

  syncCharacterCounters();
  state.initialFormSnapshot = getFormSnapshot();
  itemDialog.showModal();
  titleInput.focus();
}

export function startEditingItem(item) {
  if (itemDialog.open) return;

  state.editingItemId = item.id;
  state.titleManual = false;
  state.autoFilledTitle = null;
  state.tags = Array.isArray(item.tags)
    ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim())
    : [];
  state.activeType = item.type === 'snippet' ? 'snippet' : 'bookmark';

  hooks.onInvalidateTitleFetch?.();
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

  notesInput.value = typeof item.notes === 'string' ? item.notes : '';
  languageInput.value =
    typeof item.language === 'string' ? item.language : '';
  tagInput.value = '';
  syncTypeFields();
  hooks.onSyncTitleFetch?.();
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
  const sessionEpoch = state.sessionEpoch;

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

    if (sessionEpoch !== state.sessionEpoch) return;

    itemDialog.close();
    resetFormState();
    showToast(
      isEdit ? 'Item berhasil diperbarui.' : 'Item berhasil ditambahkan.',
    );
    fetchItems();
    refreshTagMeta();
    focusItemsHeading();
  } catch (error) {
    if (sessionEpoch !== state.sessionEpoch) return;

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
    if (sessionEpoch === state.sessionEpoch) {
      state.isSaving = false;
      itemSubmit.disabled = false;
      itemCancel.disabled = false;
      itemDialogClose.disabled = false;
      itemSubmit.textContent =
        state.editingItemId !== null ? 'Simpan perubahan' : 'Tambahkan item';
    }
  }
}

export function initItemForm(handlers = {}) {
  hooks = { ...hooks, ...handlers };
  lastFormField = titleInput;

  openAddItemButton.addEventListener('click', () => openAddDialog());
  openAddMobileButton.addEventListener('click', () => openAddDialog());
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

  addBackdropClose(itemDialog, requestCloseItemDialog);

  itemDialog.addEventListener('keydown', (event) => {
    trapDialogFocus(itemDialog, event);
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

  [titleInput, notesInput, languageInput].forEach((input) => {
    input.addEventListener('input', () => {
      syncCounterForInput(input);
    });
  });

  urlInput.addEventListener('input', () => {
    clearFieldError(urlInput, urlError);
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
}
