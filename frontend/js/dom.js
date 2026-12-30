const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export let itemsStatus;
export let itemsList;
export let loadMoreContainer;
export let loadMore;
export let loadMoreError;
export let searchInput;
export let searchClear;
export let viewFilterInputs;
export let sortFilter;
export let typeFilterInputs;
export let tagFilter;
export let tagFilterButton;
export let tagFilterButtonLabel;
export let tagPopover;
export let tagPopoverClose;
export let tagPopoverSearchWrap;
export let tagPopoverSearch;
export let tagOptions;
export let tagPopoverEmpty;
export let tagManagerOpen;
export let activeFilters;
export let filterChips;
export let resetFiltersButton;
export let itemsHeading;

export let filterSheetButton;
export let filterSheetCount;
export let filterSheet;
export let filterSheetClose;
export let filterSheetDone;
export let filterSheetReset;
export let sheetTypeFilterInputs;
export let sheetSortFilter;
export let sheetTagOptions;
export let sheetTagEmpty;

export let openAddItemButton;
export let openAddMobileButton;
export let itemDialog;
export let itemForm;
export let itemFormHeading;
export let itemFormSubtitle;
export let itemSubmit;
export let itemCancel;
export let itemDialogClose;
export let formError;
export let discardPrompt;
export let discardCancel;
export let discardConfirm;

export let deleteDialog;
export let deleteDialogTitle;
export let deleteDialogMessage;
export let deleteDialogHint;
export let deleteError;
export let deleteCancel;
export let deleteConfirm;
export let deleteConfirmLabel;

export let tagManagerDialog;
export let tagManagerClose;
export let tagManagerDone;
export let tagManagerList;
export let tagManagerEmpty;

export let exportBackupButton;
export let importBackupButton;
export let importDialog;
export let importForm;
export let importDialogClose;
export let importFile;
export let importModeInputs;
export let importReplaceWarning;
export let importError;
export let importCancel;
export let importSubmit;

export let headerMenuButton;
export let headerMenu;

export let themePicker;
export let themeButton;
export let themeMenu;
export let themeRadios;
export let themeColorMeta;

export let titleInput;
export let titleCounter;
export let titleError;
export let titleFetchButton;
export let titleFetchStatus;
export let titleFetchError;
export let typeInputs;
export let fieldUrl;
export let urlInput;
export let urlError;
export let fieldNotes;
export let notesInput;
export let notesCounter;
export let fieldCode;
export let codeInput;
export let codeError;
export let fieldLanguage;
export let languageInput;
export let languageCounter;

export let tagInputWrap;
export let tagInput;
export let tagChips;
export let tagSuggestions;
export let tagSuggestionsList;

export let installAppButton;
export let offlineBanner;
export let updateBanner;
export let updateReloadButton;

export let openBookmarkletButton;
export let bookmarkletDialog;
export let bookmarkletClose;
export let bookmarkletDone;
export let bookmarkletLink;
export let bookmarkletCode;
export let bookmarkletCopy;

export let shortcutsOpenButton;
export let shortcutsDialog;
export let shortcutsClose;
export let shortcutsDone;

export let manageInvitesOpen;
export let invitesDialog;
export let invitesClose;
export let invitesDone;
export let inviteCreateForm;
export let inviteEmail;
export let inviteEmailError;
export let inviteFormError;
export let inviteSubmit;
export let inviteResult;
export let inviteUrl;
export let inviteCopy;
export let invitesListError;
export let invitesEmpty;
export let invitesList;

export let toastRegion;

export function initDom() {
  itemsStatus = document.querySelector('#items-status');
  itemsList = document.querySelector('#items-list');
  loadMoreContainer = document.querySelector('#load-more-container');
  loadMore = document.querySelector('#load-more');
  loadMoreError = document.querySelector('#load-more-error');
  searchInput = document.querySelector('#search-input');
  searchClear = document.querySelector('#search-clear');
  viewFilterInputs = Array.from(
    document.querySelectorAll('input[name="view-filter"]'),
  );
  sortFilter = document.querySelector('#sort-filter');
  typeFilterInputs = Array.from(
    document.querySelectorAll('input[name="type-filter"]'),
  );
  tagFilter = document.querySelector('#tag-filter');
  tagFilterButton = document.querySelector('#tag-filter-button');
  tagFilterButtonLabel = document.querySelector('#tag-filter-button-label');
  tagPopover = document.querySelector('#tag-popover');
  tagPopoverClose = document.querySelector('#tag-popover-close');
  tagPopoverSearchWrap = document.querySelector('#tag-popover-search-wrap');
  tagPopoverSearch = document.querySelector('#tag-popover-search');
  tagOptions = document.querySelector('#tag-options');
  tagPopoverEmpty = document.querySelector('#tag-popover-empty');
  tagManagerOpen = document.querySelector('#tag-manager-open');
  activeFilters = document.querySelector('#active-filters');
  filterChips = document.querySelector('#filter-chips');
  resetFiltersButton = document.querySelector('#reset-filters');
  itemsHeading = document.querySelector('#items-heading');

  filterSheetButton = document.querySelector('#filter-sheet-button');
  filterSheetCount = document.querySelector('#filter-sheet-count');
  filterSheet = document.querySelector('#filter-sheet');
  filterSheetClose = document.querySelector('#filter-sheet-close');
  filterSheetDone = document.querySelector('#filter-sheet-done');
  filterSheetReset = document.querySelector('#filter-sheet-reset');
  sheetTypeFilterInputs = Array.from(
    document.querySelectorAll('input[name="sheet-type-filter"]'),
  );
  sheetSortFilter = document.querySelector('#sheet-sort-filter');
  sheetTagOptions = document.querySelector('#sheet-tag-options');
  sheetTagEmpty = document.querySelector('#sheet-tag-empty');

  openAddItemButton = document.querySelector('#open-add-item');
  openAddMobileButton = document.querySelector('#open-add-mobile');
  itemDialog = document.querySelector('#item-dialog');
  itemForm = document.querySelector('#item-form');
  itemFormHeading = document.querySelector('#item-form-heading');
  itemFormSubtitle = document.querySelector('#item-form-subtitle');
  itemSubmit = document.querySelector('#item-submit');
  itemCancel = document.querySelector('#item-cancel');
  itemDialogClose = document.querySelector('#item-dialog-close');
  formError = document.querySelector('#form-error');
  discardPrompt = document.querySelector('#discard-prompt');
  discardCancel = document.querySelector('#discard-cancel');
  discardConfirm = document.querySelector('#discard-confirm');

  deleteDialog = document.querySelector('#delete-dialog');
  deleteDialogTitle = document.querySelector('#delete-dialog-title');
  deleteDialogMessage = document.querySelector('#delete-dialog-message');
  deleteDialogHint = document.querySelector('#delete-dialog-hint');
  deleteError = document.querySelector('#delete-error');
  deleteCancel = document.querySelector('#delete-cancel');
  deleteConfirm = document.querySelector('#delete-confirm');
  deleteConfirmLabel = document.querySelector('#delete-confirm-label');

  tagManagerDialog = document.querySelector('#tag-manager-dialog');
  tagManagerClose = document.querySelector('#tag-manager-close');
  tagManagerDone = document.querySelector('#tag-manager-done');
  tagManagerList = document.querySelector('#tag-manager-list');
  tagManagerEmpty = document.querySelector('#tag-manager-empty');

  exportBackupButton = document.querySelector('#export-backup');
  importBackupButton = document.querySelector('#import-backup');
  importDialog = document.querySelector('#import-dialog');
  importForm = document.querySelector('#import-form');
  importDialogClose = document.querySelector('#import-dialog-close');
  importFile = document.querySelector('#import-file');
  importModeInputs = Array.from(
    document.querySelectorAll('input[name="import-mode"]'),
  );
  importReplaceWarning = document.querySelector('#import-replace-warning');
  importError = document.querySelector('#import-error');
  importCancel = document.querySelector('#import-cancel');
  importSubmit = document.querySelector('#import-submit');

  headerMenuButton = document.querySelector('#header-menu-button');
  headerMenu = document.querySelector('#header-menu');

  themePicker = document.querySelector('#theme-picker');
  themeButton = document.querySelector('#theme-button');
  themeMenu = document.querySelector('#theme-menu');
  themeRadios = Array.from(
    document.querySelectorAll('input[name="theme-preference"]'),
  );
  themeColorMeta = document.querySelector('#theme-color-meta');

  titleInput = document.querySelector('#item-title');
  titleCounter = document.querySelector('#item-title-counter');
  titleError = document.querySelector('#item-title-error');
  titleFetchButton = document.querySelector('#item-fetch-title');
  titleFetchStatus = document.querySelector('#item-title-fetch-status');
  titleFetchError = document.querySelector('#item-title-fetch-error');
  typeInputs = Array.from(document.querySelectorAll('input[name="type"]'));
  fieldUrl = document.querySelector('#field-url');
  urlInput = document.querySelector('#item-url');
  urlError = document.querySelector('#item-url-error');
  fieldNotes = document.querySelector('#field-notes');
  notesInput = document.querySelector('#item-notes');
  notesCounter = document.querySelector('#item-notes-counter');
  fieldCode = document.querySelector('#field-code');
  codeInput = document.querySelector('#item-code');
  codeError = document.querySelector('#item-code-error');
  fieldLanguage = document.querySelector('#field-language');
  languageInput = document.querySelector('#item-language');
  languageCounter = document.querySelector('#item-language-counter');

  tagInputWrap = document.querySelector('#tag-input-wrap');
  tagInput = document.querySelector('#item-tags');
  tagChips = document.querySelector('#tag-chips');
  tagSuggestions = document.querySelector('#tag-suggestions');
  tagSuggestionsList = document.querySelector('#tag-suggestions-list');

  installAppButton = document.querySelector('#install-app');
  offlineBanner = document.querySelector('#offline-banner');
  updateBanner = document.querySelector('#update-banner');
  updateReloadButton = document.querySelector('#update-reload');

  openBookmarkletButton = document.querySelector('#open-bookmarklet');
  bookmarkletDialog = document.querySelector('#bookmarklet-dialog');
  bookmarkletClose = document.querySelector('#bookmarklet-close');
  bookmarkletDone = document.querySelector('#bookmarklet-done');
  bookmarkletLink = document.querySelector('#bookmarklet-link');
  bookmarkletCode = document.querySelector('#bookmarklet-code');
  bookmarkletCopy = document.querySelector('#bookmarklet-copy');

  shortcutsOpenButton = document.querySelector('#shortcuts-open');
  shortcutsDialog = document.querySelector('#shortcuts-dialog');
  shortcutsClose = document.querySelector('#shortcuts-close');
  shortcutsDone = document.querySelector('#shortcuts-done');

  manageInvitesOpen = document.querySelector('#manage-invites-open');
  invitesDialog = document.querySelector('#invites-dialog');
  invitesClose = document.querySelector('#invites-close');
  invitesDone = document.querySelector('#invites-done');
  inviteCreateForm = document.querySelector('#invite-create-form');
  inviteEmail = document.querySelector('#invite-email');
  inviteEmailError = document.querySelector('#invite-email-error');
  inviteFormError = document.querySelector('#invite-form-error');
  inviteSubmit = document.querySelector('#invite-submit');
  inviteResult = document.querySelector('#invite-result');
  inviteUrl = document.querySelector('#invite-url');
  inviteCopy = document.querySelector('#invite-copy');
  invitesListError = document.querySelector('#invites-list-error');
  invitesEmpty = document.querySelector('#invites-empty');
  invitesList = document.querySelector('#invites-list');

  toastRegion = document.querySelector('#toast-region');
}

export function getButtonLabel(button) {
  return button.querySelector('.btn-label') ?? button;
}

export function queryDialogFocusableElements(dialog) {
  return dialog.querySelectorAll(FOCUSABLE_SELECTOR);
}
