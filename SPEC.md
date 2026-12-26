# SPEC: Bookmark & Snippet Vault

## 1. Masalah & Solusi
- **Masalah:** Link referensi/dokumentasi dan potongan kode sering tercecer di history browser atau catatan acak.
- **Solusi:** Dashboard web lokal (single-user) untuk menyimpan, mencari, memfilter, dan menyalin bookmark/snippet dengan cepat.

## 2. Scope Fitur
- **Tambah/Edit Item:** Pilih tipe (`bookmark` atau `snippet`), isi judul, konten (URL atau kode), tags (opsional), catatan bookmark (opsional, maks. 1000 karakter), bahasa snippet (opsional, maks. 30 karakter), favorit, dan arsip.
- **Lihat & Aksi Cepat:** Daftar satu kolom dengan tombol *Copy* sekali klik (snippet) atau buka link (bookmark), tombol cepat favorit/arsip, dan aksi khusus per tampilan.
- **Tampilan Daftar:** Segmented **Aktif / Favorit / Arsip / Sampah** dengan state kosong berbeda per tampilan dan sinkronisasi URL `?view=`.
- **Cari, Filter & Sortir:** Pencarian judul/isi/tag, filter tipe, tag, favorit, arsip, trash; sortir terbaru/terlama/judul A–Z/terakhir diperbarui; sinkronisasi filter ke URL.
- **Paginasi:** Halaman awal 20 item, tombol **Muat lebih banyak**, status jumlah "Menampilkan X dari Y item", reset ke halaman pertama saat filter/view/sort berubah.
- **Manajemen Tag:** Dialog kelola tag untuk ganti nama, merge tag yang sudah ada, dan melepas tag dari semua item dengan konfirmasi inline.
- **Sampah (Soft Delete):** Hapus biasa memindahkan item ke sampah; dari tampilan Sampah item dapat dipulihkan atau dihapus permanen lewat dialog konfirmasi.
- **Backup JSON:** Ekspor seluruh data (termasuk arsip/sampah) ke file `vault-backup-YYYYMMDD.json`; impor dengan mode **Gabungkan** (`merge`) atau **Ganti semua** (`replace`).
- **Preview Bookmark:** Chip platform dari hostname; bookmark video menampilkan thumbnail 16:9 bila tersedia, dengan fallback panel platform.
- **Judul Otomatis:** Saat URL bookmark valid diisi, judul diambil otomatis lewat metadata link (tanpa menimpa ketikan manual).
- **Catatan & Bahasa:** Catatan bookmark tampil multi-baris (aman dari HTML); bahasa snippet tampil sebagai badge dan mengaktifkan syntax highlight ringan tanpa dependency.
- **Tema:** Mode terang, gelap, atau ikuti sistem; pilihan disimpan di `localStorage`.
- **Edit & Hapus:** Perbarui item, hapus lewat dialog konfirmasi; API mendukung soft delete (trash), restore, dan hapus permanen.
- **Di luar scope:** Login/Register, autentikasi, sinkronisasi antar-perangkat, browser extension penuh, share publik.

## 3. Desain Database (PostgreSQL)

Skema dikelola dengan `node-pg-migrate` di `backend/migrations/`:
- `001_baseline` — membuat tabel `vault_items` secara idempoten (`IF NOT EXISTS`).
- `002_skema_baru` — menambahkan `updated_at`, `favorite`, `archived`, `deleted_at`, `language`, trigger `updated_at`, dan index.
- `003_catatan_bookmark` — menambahkan kolom `notes TEXT NULL` untuk catatan bookmark.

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
| `notes` | `TEXT NULL` | Catatan bookmark (opsional, maks. 1000 karakter) |

**Trigger:** `vault_items_set_updated_at` (`BEFORE UPDATE`) mengisi `updated_at = CURRENT_TIMESTAMP`.

**Index:**
- `idx_vault_items_tags_gin` — GIN pada `tags` untuk pencarian/filter tag.
- `idx_vault_items_deleted_created` — `(deleted_at, created_at DESC)` untuk daftar aktif/trash.

## 4. Endpoint REST API

Semua error dikembalikan dalam JSON `{ "error": "..." }`.

### Umum
- `GET /api/health` — cek status server, respons `{ "status": "ok" }`.
- Route `/api/*` yang tidak dikenal mengembalikan `404` JSON.
- Body JSON tidak valid → `400`, body terlalu besar (> `2mb`) → `413`.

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
  - Opsional: `tags` (string dipisah koma; di-trim dan didedupe case-insensitive), `favorite` (boolean), `archived` (boolean), `language` (string maks. 30 karakter atau `null`), `notes` (string maks. 1000 karakter atau `null`).
  - `notes` dan `language` di-trim; string kosong/`null` disimpan sebagai `NULL`. Tipe salah atau terlalu panjang → `400`.
  - Default field baru: `favorite=false`, `archived=false`, `language=null`, `notes=null`; field `notes` selalu ada di respons.
- `PUT /api/items/:id` — edit item, respons `200`.
  - Field lama (`title`, `type`, `content`, `tags`) tetap wajib dikirim.
  - Field baru (`favorite`, `archived`, `language`, `notes`) opsional: jika tidak dikirim, nilai lama dipertahankan. `language: null`/string kosong atau `notes: null`/string kosong mengosongkan nilai.
  - `400` validasi gagal, `404` item tidak ditemukan.
- `PATCH /api/items/:id` — update parsial untuk subset field `{ favorite, archived, language, notes }`, respons `200`.
  - Minimal satu field harus dikirim; body kosong atau field tak dikenal → `400`.
  - Validasi tipe/panjang sama seperti `POST`/`PUT`; hanya kolom yang dikirim yang diubah, nilai lain dipertahankan.
  - `updated_at` ikut diperbarui melalui trigger. ID tidak valid/tidak ditemukan → `404`.
- `DELETE /api/items/:id` — **soft delete** (default): mengisi `deleted_at` (pindah ke Sampah) tanpa menghapus baris, respons item dengan `deleted_at` terisi. Item yang masih bisa dipulihkan lewat restore. `404` jika item tidak ada atau sudah berada di trash.
- `DELETE /api/items/:id?permanent=true` — **hapus permanen** dari database (tidak bisa dipulihkan), respons item yang dihapus. `404` jika item tidak ditemukan (termasuk item yang sudah dihapus permanen). Nilai `permanent` selain `true`/`false` → `400`.
- `POST /api/items/:id/restore` — pulihkan item dari Sampah (`deleted_at = NULL`), respons item. Status arsip/favorit/field lain tidak berubah. `404` jika item tidak ada atau tidak sedang di trash.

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

### Backup
- `GET /api/backup/export` — ekspor seluruh isi database ke JSON:
  ```json
  {
    "version": 1,
    "exportedAt": "2026-12-27T00:00:00.000Z",
    "items": []
  }
  ```
  `items` berisi semua baris `vault_items` (termasuk arsip dan sampah), kolom lengkap (`id`, `title`, `type`, `content`, `tags`, `favorite`, `archived`, `language`, `notes`, `created_at`, `updated_at`, `deleted_at`), urut `id ASC`.
- `POST /api/backup/import` — impor backup dalam satu transaksi.
  - Body: `{ "mode": "merge" | "replace", "items": [...] }`.
  - Seluruh item divalidasi lebih dulu; jika ada yang invalid atau `mode` bukan `merge`/`replace` → `400` dan database tidak berubah.
  - `replace`: menghapus semua data lama lalu insert ulang seluruh item (identitas ID di-reset); `merge`: menambah semua item tanpa dedupe.
  - Field `id` pada item diabaikan; `created_at`/`updated_at`/`deleted_at` dipertahankan bila timestamp valid (fallback ke waktu sekarang/`created_at`). `tags` berupa array string (di-trim dan didedupe case-insensitive); `language` maks. 30 karakter dan `notes` maks. 1000 karakter.
  - Respons: `{ "mode": "merge", "imported": 12 }`.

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

## 5. Fitur Frontend V2 (Tahap 3)

Frontend tetap Vanilla JS ES module tanpa bundler, satu file `style.css`, dan semua fitur baru konsisten di tema terang/gelap serta mobile 320/390 tanpa overflow horizontal.

- **Toolbar tampilan & sortir:** segmented Aktif/Favorit/Arsip/Sampah (`#view-filter`, `state.filters.view`, URL `?view=`, default `active` tidak ditulis), `select#sort-filter` berisi Terbaru/Terlama/Judul A–Z/Terakhir diperbarui (`?sort=`, default `newest`). Perubahan filter/view/sort disinkronkan ke URL dan mereset paginasi.
- **Paginasi:** `fetchItems` mengirim `limit=20` dan `offset`, membaca total dari `X-Total-Count`; tombol `#load-more` menambah kartu tanpa menghapus kartu lama, menampilkan status loading "Memuat…", error append inline/toast tanpa menghilangkan daftar, dan status "Menampilkan X dari Y item".
- **Aksi cepat kartu:** tombol favorit (`aria-pressed`, "Tandai favorit"/"Hapus dari favorit") dan arsip ("Arsipkan"/"Kembalikan dari arsip") memakai `PATCH /api/items/:id`; tombol dinonaktifkan saat request, menampilkan toast sukses/gagal, refresh daftar & metadata tag, dan memindahkan fokus ke heading bila kartu hilang dari daftar.
- **Sampah & dialog hapus:** view Sampah hanya menampilkan aksi **Pulihkan** (`POST /api/items/:id/restore`, toast "Item dipulihkan dari sampah.") dan **Hapus permanen** (`DELETE ...?permanent=true`). Dialog hapus punya dua mode: hapus biasa ("Pindahkan ke sampah?", hint "Item masih bisa dipulihkan dari Sampah.") dan permanen ("Hapus permanen item?", hint "Tindakan ini tidak dapat dibatalkan.").
- **Catatan bookmark:** field `#field-notes` (`textarea#item-notes`, maks. 1000 karakter) hanya tampil untuk bookmark; kata kunci `notes` masuk snapshot dirty guard dan payload simpan (`null` bila kosong), tampil di kartu sebagai `p.item-notes` via `textContent` dengan `white-space: pre-wrap`.
- **Bahasa snippet:** field `#field-language` (`input#item-language`, maks. 30 karakter + `datalist` saran) hanya tampil untuk snippet; badge `.item-language` tampil di kartu bila terisi; bookmark mengirim `language: null`.
- **Syntax highlight:** `frontend/js/highlight.js` highlighter ringan tanpa dependency untuk `js`, `ts`, `json`, `html`, `css`, `sql`, `python`, `bash` (termasuk alias umum). Token dibuat sebagai node DOM `<span class="tok-...">` dengan `textContent` sehingga aman dari XSS; bahasa kosong/tidak dikenal dirender teks polos. Tombol Copy tetap menyalin konten mentah; collapse/expand tetap berlaku untuk kode panjang.
- **Manajemen tag:** tombol "Kelola tag" di footer popover tag membuka dialog `#tag-manager-dialog` berisi daftar tag + jumlah item dari `GET /api/tags`. Mendukung rename inline, merge otomatis bila nama baru sudah ada, validasi kosong/koma, error inline/busy/toast, konfirmasi hapus inline (bukan `window.confirm`), sinkronisasi filter tag aktif bila di-rename/dihapus, serta focus trap/Escape/klik backdrop.
- **Export/Import JSON:** tombol **Ekspor** di header memanggil `GET /api/backup/export` lalu mengunduh `vault-backup-YYYYMMDD.json` via Blob; tombol **Impor** membuka `#import-dialog` dengan file input JSON, mode `merge` (default)/`replace` beserta peringatan replace, validasi file/format dan error inline, busy state, toast jumlah item, refresh daftar + metadata tag, dan fokus heading setelah sukses.

## 6. Konfigurasi Environment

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

## 7. Pengujian

- Runner: `node:test` (bawaan Node.js) + `supertest`.
- Database test terpisah: `bookmark_vault_test` (bisa diganti via `TEST_PGDATABASE`). Script `npm test` membuat DB test bila belum ada dan menjalankan migrasi sebelum tes.
- Cakupan: validasi/CRUD lama, field baru, catatan bookmark (`notes`), bahasa snippet (`language`), `PATCH` parsial, filter/sort/paginasi, trash/restore/hapus permanen, endpoint tag, export/import backup JSON (validasi, merge, replace, rollback), serta validasi dan parser `link-preview` tanpa jaringan.
- CI: `.github/workflows/ci.yml` menjalankan `npm ci` dan `npm test` dengan service PostgreSQL 16, serta `npm run check` di `frontend/` untuk memeriksa sintaks modul JavaScript.

## 8. Struktur Folder
```text
bookmark-snippet-vault/
├── .github/
│   ├── copilot-instructions.md
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── migrations/
│   │   ├── 001_baseline.js
│   │   ├── 002_skema_baru.js
│   │   └── 003_catatan_bookmark.js
│   ├── src/
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── db.js
│   │   ├── linkPreview.js
│   │   ├── server.js
│   │   └── routes/
│   │       ├── backup.js
│   │       ├── items.js
│   │       ├── linkPreview.js
│   │       └── tags.js
│   ├── test/
│   │   ├── helpers/
│   │   ├── setup-db.js
│   │   ├── backup.test.js
│   │   ├── items.test.js
│   │   ├── linkPreview.test.js
│   │   ├── notes.test.js
│   │   ├── patch-item.test.js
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
│       ├── item-form.js      # modal tambah/edit, validasi, catatan/bahasa, tag, dirty guard
│       ├── title-autofill.js # autofill judul bookmark & tombol "Ambil judul"
│       ├── highlight.js      # syntax highlight ringan tanpa dependency
│       ├── tag-manager.js    # dialog kelola tag (rename/merge/hapus)
│       ├── backup.js         # UI export/import backup JSON
│       └── delete-dialog.js  # dialog hapus (sampah/permanen) & confirmDeleteItem
├── docker-compose.yml
├── init.sql
├── README.md
├── SPEC.md
├── TASK.md
├── QA-REPORT-V2.md
└── .gitignore
```
