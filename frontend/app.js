const API_ITEMS_URL = 'http://localhost:3000/api/items';

const itemsStatus = document.querySelector('#items-status');
const itemsList = document.querySelector('#items-list');
const itemForm = document.querySelector('#item-form');
const itemSubmit = document.querySelector('#item-submit');
const itemCancelEdit = document.querySelector('#item-cancel-edit');
const formStatus = document.querySelector('#form-status');
const itemFormHeading = document.querySelector('#item-form-heading');
const searchInput = document.querySelector('#search-input');
const typeFilter = document.querySelector('#type-filter');
const tagFilter = document.querySelector('#tag-filter');

let editingItemId = null;

function setItemsStatus(message, state = '') {
  itemsStatus.textContent = message;
  itemsStatus.className = 'items-status';

  if (state) {
    itemsStatus.classList.add(state);
  }
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const temporaryInput = document.createElement('textarea');
    temporaryInput.value = text;
    temporaryInput.setAttribute('readonly', '');
    temporaryInput.style.position = 'fixed';
    temporaryInput.style.opacity = '0';
    document.body.append(temporaryInput);
    temporaryInput.select();
    document.execCommand('copy');
    temporaryInput.remove();
  }

  button.textContent = 'Copied!';
  button.classList.add('copied');

  setTimeout(() => {
    button.textContent = 'Copy';
    button.classList.remove('copied');
  }, 1500);
}

function createItemCard(item) {
  const card = document.createElement('article');
  card.className = 'item-card';

  const header = document.createElement('div');
  header.className = 'item-card-header';

  const title = document.createElement('h3');
  title.textContent = item.title;

  const type = document.createElement('span');
  type.className = 'item-type';
  type.textContent = item.type;

  header.append(title, type);

  if (item.type === 'snippet') {
    const code = document.createElement('pre');
    code.textContent = item.content;
    card.append(header, code);
  } else {
    const content = document.createElement('p');
    content.className = 'item-content';
    content.textContent = item.content;
    card.append(header, content);
  }

  if (Array.isArray(item.tags) && item.tags.length > 0) {
    const tags = document.createElement('div');
    tags.className = 'item-tags';

    item.tags.forEach((tag) => {
      const tagElement = document.createElement('span');
      tagElement.className = 'item-tag';
      tagElement.textContent = `#${tag}`;
      tags.append(tagElement);
    });

    card.append(tags);
  }

  const actions = document.createElement('div');
  actions.className = 'item-actions';

  if (item.type === 'snippet') {
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.textContent = 'Copy';
    copyButton.addEventListener('click', () => {
      copyText(item.content, copyButton);
    });
    actions.append(copyButton);
  } else {
    const openLink = document.createElement('a');
    openLink.href = item.content;
    openLink.textContent = 'Buka link';
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    actions.append(openLink);
  }

  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.textContent = 'Edit';
  editButton.addEventListener('click', () => {
    startEditingItem(item);
  });
  actions.append(editButton);

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'delete-button';
  deleteButton.textContent = 'Hapus';
  deleteButton.addEventListener('click', () => {
    deleteItem(item);
  });
  actions.append(deleteButton);

  card.append(actions);

  return card;
}

function renderItems(items) {
  itemsList.replaceChildren();

  if (items.length === 0) {
    setItemsStatus('Belum ada item.', 'empty');
    return;
  }

  setItemsStatus(`${items.length} item`);

  items.forEach((item) => {
    itemsList.append(createItemCard(item));
  });
}

async function fetchItems() {
  setItemsStatus('Loading...');
  itemsList.replaceChildren();

  const params = new URLSearchParams();
  const search = searchInput.value.trim();
  const type = typeFilter.value;
  const tag = tagFilter.value.trim();

  if (search) params.set('search', search);
  if (type) params.set('type', type);
  if (tag) params.set('tag', tag);

  const url = params.size
    ? `${API_ITEMS_URL}?${params.toString()}`
    : API_ITEMS_URL;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || 'Gagal memuat item.');
    }

    const items = await response.json();
    renderItems(items);
  } catch (error) {
    setItemsStatus(
      error instanceof Error
        ? `Gagal memuat item: ${error.message}`
        : 'Gagal memuat item.',
      'error',
    );
  }
}

function setFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.style.color = isError ? 'var(--danger)' : 'var(--success)';
}

function startEditingItem(item) {
  editingItemId = item.id;
  document.querySelector('#item-title').value = item.title;
  document.querySelector('#item-type').value = item.type;
  document.querySelector('#item-content').value = item.content;
  document.querySelector('#item-tags').value =
    Array.isArray(item.tags) ? item.tags.join(', ') : '';

  itemFormHeading.textContent = 'Edit item';
  itemSubmit.textContent = 'Simpan perubahan';
  itemCancelEdit.hidden = false;
  setFormStatus('');
  itemForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetItemForm() {
  editingItemId = null;
  itemForm.reset();
  itemFormHeading.textContent = 'Tambah item';
  itemSubmit.textContent = 'Simpan';
  itemCancelEdit.hidden = true;
  setFormStatus('');
}

async function deleteItem(item) {
  const confirmed = window.confirm(
    `Hapus "${item.title}"?`,
  );

  if (!confirmed) return;

  try {
    const response = await fetch(`${API_ITEMS_URL}/${item.id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || 'Gagal menghapus item.');
    }

    if (editingItemId === item.id) {
      resetItemForm();
    }

    setFormStatus('Item berhasil dihapus.');
    await fetchItems();
  } catch (error) {
    setFormStatus(
      error instanceof Error
        ? `Gagal menghapus item: ${error.message}`
        : 'Gagal menghapus item.',
      true,
    );
  }
}

async function saveItem(event) {
  event.preventDefault();

  const formData = new FormData(itemForm);
  const item = {
    title: formData.get('title').trim(),
    type: formData.get('type'),
    content: formData.get('content').trim(),
    tags: formData.get('tags').trim(),
  };

  itemSubmit.disabled = true;
  itemSubmit.textContent = editingItemId
    ? 'Memperbarui...'
    : 'Menambahkan...';
  setFormStatus('');

  try {
    const url = editingItemId
      ? `${API_ITEMS_URL}/${editingItemId}`
      : API_ITEMS_URL;
    const response = await fetch(url, {
      method: editingItemId ? 'PUT' : 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(item),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || 'Gagal menambahkan item.');
    }

    const successMessage = editingItemId
      ? 'Item berhasil diperbarui.'
      : 'Item berhasil ditambahkan.';
    resetItemForm();
    setFormStatus(successMessage);
    await fetchItems();
  } catch (error) {
    setFormStatus(
      error instanceof Error
        ? `Gagal menyimpan item: ${error.message}`
        : 'Gagal menyimpan item.',
      true,
    );
  } finally {
    itemSubmit.disabled = false;
    itemSubmit.textContent = editingItemId
      ? 'Simpan perubahan'
      : 'Simpan';
  }
}

itemForm.addEventListener('submit', saveItem);
itemCancelEdit.addEventListener('click', resetItemForm);

let searchTimer;

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fetchItems, 300);
});

typeFilter.addEventListener('change', fetchItems);
tagFilter.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fetchItems, 300);
});

fetchItems();
