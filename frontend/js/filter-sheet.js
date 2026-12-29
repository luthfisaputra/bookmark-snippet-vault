import {
  filterSheet,
  filterSheetButton,
  filterSheetClose,
  filterSheetDone,
  filterSheetReset,
} from './dom.js';
import { state } from './state.js';
import { refreshTagMeta } from './tags.js';
import { closeTagPopover, resetFilters } from './filters.js';
import { addBackdropClose, trapDialogFocus } from './dialogs.js';

let lastTrigger = null;

export function openFilterSheet() {
  if (filterSheet.open) return;

  lastTrigger = filterSheetButton;
  closeTagPopover();
  filterSheet.showModal();

  const checkedType = filterSheet.querySelector(
    'input[name="sheet-type-filter"]:checked',
  );
  if (checkedType instanceof HTMLElement) {
    checkedType.focus();
  } else {
    filterSheetClose.focus();
  }

  if (state.tagMetaStatus === 'error') {
    refreshTagMeta();
  }
}

function closeFilterSheet() {
  if (filterSheet.open) {
    filterSheet.close();
  }
}

function handleFilterSheetClosed() {
  const trigger = lastTrigger ?? filterSheetButton;
  lastTrigger = null;

  if (trigger instanceof HTMLElement && trigger.isConnected) {
    trigger.focus();
  }
}

export function initFilterSheet() {
  filterSheetButton.addEventListener('click', openFilterSheet);
  filterSheetClose.addEventListener('click', closeFilterSheet);
  filterSheetDone.addEventListener('click', closeFilterSheet);
  filterSheetReset.addEventListener('click', () => {
    resetFilters();
  });

  addBackdropClose(filterSheet, closeFilterSheet);

  filterSheet.addEventListener('keydown', (event) => {
    trapDialogFocus(filterSheet, event);
  });

  filterSheet.addEventListener('close', handleFilterSheetClosed);
}
