# SPEC: Bookmark & Snippet Vault (MVP)

## 1. Masalah & Solusi
- **Masalah:** Link referensi/dokumentasi dan potongan kode sering tercecer di history browser atau catatan acak.
- **Solusi:** Dashboard web lokal (single-user) untuk menyimpan, mencari, memfilter, dan menyalin bookmark/snippet dengan cepat.

## 2. Scope Fitur (MVP)
- **Tambah Item:** Pilih tipe (`bookmark` atau `snippet`), isi judul, konten (URL atau kode), dan tags (opsional).
- **Lihat & Aksi Cepat:** Daftar item dengan tombol *Copy* sekali klik (snippet) atau buka link (bookmark).
- **Cari & Filter:** Pencarian berdasarkan judul/isi, serta filter berdasarkan tipe atau tag.
- **Edit & Hapus:** Perbarui atau hapus item.
- **Di luar scope (Skip dulu):** Login/Register, browser extension, fitur share publik.

## 3. Desain Database (PostgreSQL)
Tabel: `vault_items`

| Kolom | Tipe Data | Keterangan |
| :--- | :--- | :--- |
| `id` | `SERIAL PRIMARY KEY` | ID unik |
| `title` | `VARCHAR(150) NOT NULL` | Judul bookmark/snippet |
| `type` | `VARCHAR(20) NOT NULL` | `'bookmark'` atau `'snippet'` |
| `content` | `TEXT NOT NULL` | URL atau potongan kode |
| `tags` | `TEXT[]` | Array tag (misal: `ARRAY['js','sql']`) |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | Waktu dibuat |

## 4. Endpoint REST API
- `GET /api/items` — Ambil semua item (mendukung query `?search=&type=&tag=`)
- `GET /api/items/:id` — Ambil detail 1 item
- `POST /api/items` — Tambah item baru
- `PUT /api/items/:id` — Edit item
- `DELETE /api/items/:id` — Hapus item

## 5. Struktur Folder
```text
bookmark-snippet-vault/
├── .github/
│   └── copilot-instructions.md
├── backend/
│   ├── src/
│   │   ├── db.js
│   │   ├── routes/
│   │   │   └── items.js
│   │   └── server.js
│   ├── .env
│   └── package.json
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── init.sql
├── SPEC.md
├── TASKS.md
└── .gitignore