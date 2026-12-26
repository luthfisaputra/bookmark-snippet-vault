# SPEC: Bookmark & Snippet Vault

## 1. Masalah & Solusi
- **Masalah:** Link referensi/dokumentasi dan potongan kode sering tercecer di history browser atau catatan acak.
- **Solusi:** Dashboard web lokal (single-user) untuk menyimpan, mencari, memfilter, dan menyalin bookmark/snippet dengan cepat.

## 2. Scope Fitur
- **Tambah/Edit Item:** Pilih tipe (`bookmark` atau `snippet`), isi judul, konten (URL atau kode), tags (opsional), bahasa snippet (opsional), favorit, dan arsip.
- **Lihat & Aksi Cepat:** Daftar satu kolom dengan tombol *Copy* sekali klik (snippet) atau buka link (bookmark).
- **Cari & Filter:** Pencarian judul/isi/tag, filter tipe, tag, favorit, arsip, serta sinkronisasi filter ke URL.
- **Preview Bookmark:** Chip platform dari hostname; bookmark video menampilkan thumbnail 16:9 bila tersedia, dengan fallback panel platform.
- **Judul Otomatis:** Saat URL bookmark valid diisi, judul diambil otomatis lewat metadata link (tanpa menimpa ketikan manual).
- **Tema:** Mode terang, gelap, atau ikuti sistem; pilihan disimpan di `localStorage`.
- **Edit & Hapus:** Perbarui item, hapus lewat dialog konfirmasi; API mendukung soft delete (trash), restore, dan hapus permanen.
- **API v2:** Filter lanjutan, sortir, paginasi, manajemen tag, serta fondasi favorit/arsip/trash untuk UI tahap berikutnya.
- **Di luar scope:** Login/Register, autentikasi, sinkronisasi antar-perangkat, browser extension penuh, share publik.

## 3. Desain Database (PostgreSQL)

Skema dikelola dengan `node-pg-migrate` di `backend/migrations/`:
- `001_baseline` — membuat tabel `vault_items` secara idempoten (`IF NOT EXISTS`).
- `002_skema_baru` — menambahkan `updated_at`, `favorite`, `archived`, `deleted_at`, `language`, trigger `updated_at`, dan index.

Tabel: `vault_items`

| Kolom | Tipe Data | Keterangan |
| :--- | :--- | :--- |
| `id` | `SERIAL PRIMARY KEY` | ID unik |
| `title` | `VARCHAR(150) NOT NULL` | Judul bookmark/snippet |
| `type` | `VARCHAR(20) NOT NULL` | `'bookmark'` atau `'snippet'` (CHECK constraint) |
| `content` | `TEXT NOT NULL` | URL atau potongan kode |
| `tags` | `TEXT[] DEFAULT ARRAY[]::TEXT[]` | Array tag, misal `ARRAY['js','sql']` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | Waktu dibuat |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP` | Diperbarui otomatis oleh trigger `BEFORE UPDATE` |
| `favorite` | `BOOLEAN NOT NULL DEFAULT false` | Penanda favorit |
| `archived` | `BOOLEAN NOT NULL DEFAULT false` | Penanda arsip |
| `deleted_at` | `TIMESTAMPTZ NULL` | Terisi saat item dipindah ke trash (soft delete) |
| `language` | `VARCHAR(30) NULL` | Bahasa snippet (opsional) |

**Trigger:** `vault_items_set_updated_at` (`BEFORE UPDATE`) mengisi `updated_at = CURRENT_TIMESTAMP`.

**Index:**
- `idx_vault_items_tags_gin` — GIN pada `tags` untuk pencarian/filter tag.
- `idx_vault_items_deleted_created` — `(deleted_at, created_at DESC)` untuk daftar aktif/trash.

## 4. Endpoint REST API

Semua error dikembalikan dalam JSON `{ "error": "..." }`.

### Umum
- `GET /api/health` — cek status server, respons `{ "status": "ok" }`.
- Route `/api/*` yang tidak dikenal mengembalikan `404` JSON.
- Body JSON tidak valid → `400`, body terlalu besar → `413`.

### Items
- `GET /api/items` — daftar item (array JSON). Header `X-Total-Count` selalu berisi total baris yang cocok sebelum paginasi.
  - Query filter: `type=`, `tag=` (case-insensitive), `search=` (judul/isi/tag, `ILIKE`), `favorite=true|false`, `archived=true|false`, `trashed=true|false`.
  - Default: hanya item aktif (`deleted_at IS NULL` dan `archived = false`).
  - `trashed=true` menampilkan item di sampah (filter arsip tidak diterapkan kecuali `archived` dikirim eksplisit).
  - `sort=newest|oldest|title|updated` (default `newest`; `title` case-insensitive).
  - Paginasi opsional: `limit` (bilangan bulat ≥ 1), `offset` (bilangan bulat ≥ 0).
  - Nilai query tidak valid atau dikirim ganda → `400`.
- `GET /api/items/:id` — detail satu item (termasuk item yang sudah diarsipkan/terhapus); `404` jika tidak ada atau ID tidak valid.
- `POST /api/items` — tambah item, respons `201`.
  - Wajib: `title` (string non-kosong), `type` (`bookmark`/`snippet`), `content` (string non-kosong).
  - Opsional: `tags` (string dipisah koma; di-trim dan didedupe case-insensitive), `favorite` (boolean), `archived` (boolean), `language` (string maks. 30 karakter atau `null`).
  - Default field baru: `favorite=false`, `archived=false`, `language=null`.
- `PUT /api/items/:id` — edit item, respons `200`.
  - Field lama (`title`, `type`, `content`, `tags`) tetap wajib dikirim.
  - Field baru (`favorite`, `archived`, `language`) opsional: jika tidak dikirim, nilai lama dipertahankan. `language: null` atau string kosong mengosongkan nilai.
  - `400` validasi gagal, `404` item tidak ditemukan.
- `DELETE /api/items/:id` — soft delete: mengisi `deleted_at` (pindah ke trash), respons item terhapus. `404` jika item tidak ada atau sudah di trash.
- `DELETE /api/items/:id?permanent=true` — hapus permanen dari database, respons item yang dihapus. `404` jika tidak ada. Nilai `permanent` selain `true`/`false` → `400`.
- `POST /api/items/:id/restore` — pulihkan item dari trash (`deleted_at = NULL`), respons item. `404` jika item tidak ada atau tidak sedang di trash.

### Tags
- `GET /api/tags` — daftar tag dari item aktif (tidak terhapus dan tidak terarsip), dikelompokkan case-insensitive:
  ```json
  [{ "name": "js", "count": 3 }, { "name": "sql", "count": 1 }]
  ```
- `PUT /api/tags/:name` — rename tag di semua item; jika nama baru sudah ada, tag otomatis digabung (merge) tanpa duplikat.
  - Body: `{ "name": "nama-baru" }` (alias `newName` juga diterima). Nama baru wajib non-kosong dan tanpa koma.
  - Respons: `{ "from": "lama", "to": "baru", "updated": 2 }`.
- `DELETE /api/tags/:name` — lepas tag dari semua item (case-insensitive).
  - Respons: `{ "name": "tag", "updated": 2 }`.

### Link Preview
- `GET /api/link-preview?url=…` — ambil metadata link untuk preview dan autofill judul; tidak disimpan ke database.
  - Respons sukses:
    ```json
    {
      "requestedUrl": "https://example.com/",
      "finalUrl": "https://example.com/",
      "title": "Contoh",
      "siteName": "Example",
      "kind": "website",
      "provider": null,
      "thumbnailUrl": "https://example.com/thumb.png"
    }
    ```
    `kind`: `video` | `website`; `provider`: `youtube` | `vimeo` | `dailymotion` | `null`.
  - Validasi: hanya `http`/`https`, tolak kredensial di URL, host lokal, dan alamat IP privat/reserved; validasi DNS dan pin koneksi ke IP publik.
  - Batas: redirect maksimal 3, timeout total ±5 detik (oEmbed ±2,5 detik), HTML maks. 512 KB, JSON oEmbed maks. 128 KB, hanya `content-type` HTML/JSON dan `content-encoding: identity`.
  - Urutan: oEmbed YouTube/Vimeo/Dailymotion lebih dulu, lalu fallback metadata halaman (Open Graph/Twitter/`<title>`). Thumbnail oEmbed divalidasi agar tetap URL publik.
  - Cache memori 10 menit, maksimal 200 entri.
  - Error: `400` URL tidak valid/diblokir, `502` gagal fetch/metadata, `504` timeout.
- Deteksi platform di frontend (chip): YouTube, Vimeo, Dailymotion, GitHub, GitLab, Medium, Stack Overflow, MDN, Figma, X, Instagram, TikTok, Facebook, Reddit, LinkedIn, Wikipedia, npm, CodePen, Dribbble, Behance, Notion; fallback domain tanpa `www.`.

## 5. Konfigurasi Environment

`backend/.env` (contoh di `backend/.env.example`):

| Variabel | Wajib | Keterangan |
| :--- | :--- | :--- |
| `PGHOST` | Ya | Host PostgreSQL |
| `PGDATABASE` | Ya | Nama database |
| `PGUSER` | Ya | User PostgreSQL |
| `PGPORT` | Tidak | Default `5432`, harus 1–65535 |
| `PGPASSWORD` | Tidak | Password PostgreSQL |
| `PORT` | Tidak | Default `3000`, harus 1–65535 |
| `CORS_ORIGIN` | Tidak | Daftar origin dipisah koma untuk mode dev frontend terpisah |

Konfigurasi tidak valid membuat server gagal cepat dengan pesan error yang jelas.

## 6. Pengujian

- Runner: `node:test` (bawaan Node.js) + `supertest`.
- Database test terpisah: `bookmark_vault_test` (bisa diganti via `TEST_PGDATABASE`). Script `npm test` membuat DB test bila belum ada dan menjalankan migrasi sebelum tes.
- Cakupan: validasi/CRUD lama, field baru, filter/sort/paginasi, trash/restore/hapus permanen, endpoint tag, serta validasi dan parser `link-preview` tanpa jaringan.
- CI: `.github/workflows/ci.yml` menjalankan `npm ci` dan `npm test` dengan service PostgreSQL 16, serta `npm run check` di `frontend/` untuk memeriksa sintaks modul JavaScript.

## 7. Struktur Folder
```text
bookmark-snippet-vault/
├── .github/
│   ├── copilot-instructions.md
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── migrations/
│   │   ├── 001_baseline.js
│   │   └── 002_skema_baru.js
│   ├── src/
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── db.js
│   │   ├── linkPreview.js
│   │   ├── server.js
│   │   └── routes/
│   │       ├── items.js
│   │       ├── linkPreview.js
│   │       └── tags.js
│   ├── test/
│   │   ├── helpers/
│   │   ├── setup-db.js
│   │   ├── items.test.js
│   │   ├── linkPreview.test.js
│   │   ├── tags.test.js
│   │   └── trash.test.js
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── package.json          # {"type":"module"} + script cek sintaks
│   └── js/
│       ├── main.js           # entry: import & init semua fitur
│       ├── dom.js            # referensi elemen DOM terpusat
│       ├── state.js          # state bersama
│       ├── api.js            # endpoint + fetch wrapper
│       ├── utils.js          # helper murni
│       ├── theme.js          # mode terang/gelap & sinkronisasi tema
│       ├── ui.js             # createIcon, showToast, copyText
│       ├── dialogs.js        # focus trap, backdrop close, helper dialog
│       ├── preview.js        # deteksi platform, cache, preview video/link
│       ├── items.js          # fetch + render daftar, kartu, state block
│       ├── filters.js        # cari, filter tipe/tag, popover, chip, sinkron URL
│       ├── tags.js           # metadata tag global (counts & knownTags)
│       ├── item-form.js      # modal tambah/edit, validasi, input tag, dirty guard
│       ├── title-autofill.js # autofill judul bookmark & tombol "Ambil judul"
│       └── delete-dialog.js  # dialog hapus & confirmDeleteItem
├── docker-compose.yml
├── init.sql
├── README.md
├── SPEC.md
├── TASK.md
└── .gitignore
```
