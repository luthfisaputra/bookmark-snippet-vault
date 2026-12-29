import { initDom } from './dom.js';
import { initHeaderMenu } from './header-menu.js';
import { initFilterSheet } from './filter-sheet.js';
import { initTheme, initThemeControls } from './theme.js';
import { initItems } from './items.js';
import {
  applyFiltersFromUrl,
  filterByTagFromCard,
  initFilters,
  refreshTagPopoverOptions,
  resetFilters,
  setView,
} from './filters.js';
import { initTags, refreshTagMeta } from './tags.js';
import {
  initItemForm,
  openAddDialog,
  renderTagSuggestions,
  startEditingItem,
} from './item-form.js';
import {
  handleBookmarkAutofillInput,
  initTitleAutofill,
  invalidateTitleFetch,
  updateTitleFetchButton,
} from './title-autofill.js';
import { initDeleteDialog, openDeleteDialog } from './delete-dialog.js';
import { initTagManager, syncTagManagerList } from './tag-manager.js';
import { initBackup } from './backup.js';
import { initPwa } from './pwa.js';
import {
  consumePendingAddFromUrl,
  initBookmarklet,
  openBookmarkletDialog,
} from './bookmarklet.js';
import { initShortcuts } from './shortcuts.js';

function initApp() {
  initDom();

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
      syncTagManagerList();
    },
  });

  initFilters({ onRequestTagRefresh: refreshTagMeta });
  initFilterSheet();
  initTagManager();

  initItemForm({
    onTypeChange: handleBookmarkAutofillInput,
    onInvalidateTitleFetch: invalidateTitleFetch,
    onSyncTitleFetch: updateTitleFetchButton,
  });
  initTitleAutofill();
  initDeleteDialog();
  initBackup();
  initBookmarklet();
  initShortcuts({
    onOpenAdd: () => openAddDialog(),
    onSetView: setView,
    onOpenBookmarklet: openBookmarkletDialog,
  });
  initPwa();

  initTheme();
  initThemeControls();
  initHeaderMenu();
  const pendingAdd = consumePendingAddFromUrl();
  applyFiltersFromUrl();
  refreshTagMeta();
  if (pendingAdd) {
    openAddDialog(pendingAdd);
  }
}

initApp();
