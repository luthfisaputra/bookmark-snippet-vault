export const state = {
  themePreference: 'system',
  editingItemId: null,
  initialFormSnapshot: null,
  isSaving: false,
  titleManual: false,
  autoFilledTitle: null,
  titleFetchRequestId: 0,
  titleFetchTimer: null,
  titleFetchPending: false,
  pendingDeleteItem: null,
  pendingDeleteMode: 'trash',
  isDeleting: false,
  activeType: 'bookmark',
  tags: [],
  knownTags: [],
  tagCounts: [],
  tagMetaStatus: 'loading',
  filters: {
    search: '',
    type: '',
    tag: '',
    view: 'active',
    sort: 'newest',
  },
};

export function resetFiltersState() {
  state.filters = {
    search: '',
    type: '',
    tag: '',
    view: 'active',
    sort: 'newest',
  };
}
