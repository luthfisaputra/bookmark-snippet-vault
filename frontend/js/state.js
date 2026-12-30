export const state = {
  themePreference: 'system',
  sessionEpoch: 0,
  user: null,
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

// Bersihkan seluruh state milik sesi pengguna tanpa menghapus preferensi tema.
export function resetAppState() {
  if (state.titleFetchTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(state.titleFetchTimer);
  }

  state.sessionEpoch += 1;
  state.user = null;
  state.editingItemId = null;
  state.initialFormSnapshot = null;
  state.isSaving = false;
  state.titleManual = false;
  state.autoFilledTitle = null;
  state.titleFetchRequestId += 1;
  state.titleFetchTimer = null;
  state.titleFetchPending = false;
  state.pendingDeleteItem = null;
  state.pendingDeleteMode = 'trash';
  state.isDeleting = false;
  state.activeType = 'bookmark';
  state.tags = [];
  state.knownTags = [];
  state.tagCounts = [];
  state.tagMetaStatus = 'loading';
  resetFiltersState();
}
