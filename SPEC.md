# SPEC: Bookmark & Snippet Vault

## 1. Masalah & Solusi
- **Masalah:** Link referensi/dokumentasi dan potongan kode sering tercecer di history browser atau catatan acak.
- **Solusi:** Dashboard web lokal (single-user) untuk menyimpan, mencari, memfilter, dan menyalin bookmark/snippet dengan cepat.

## 2. Scope Fitur
- **Tambah/Edit Item:** Pilih tipe (`bookmark` atau `snippet`), isi judul, konten (URL atau kode), tags (opsional), catatan bookmark (opsional, maks. 1000 karakter), bahasa snippet (opsional, maks. 30 karakter), favorit, dan arsip.
- **Lihat & Aksi Cepat:** Daftar satu kolom dengan tombol *Copy* sekali klik (snippet) atau buka link (bookmark), tombol cepat favorit/arsip, dan aksi khusus per tampilan.
- **Tampilan Daftar:** Navigasi **Aktif / Favorit / Arsip / Sampah** dengan state kosong berbeda per tampilan dan sinkronisasi URL `?view=`. Di desktop berupa navigasi vertikal di sidebar filter, di mobile ≤600px berupa **bottom nav 5 slot** dengan tombol **Tambah** di tengah.
- **Cari, Filter & Sortir:** Pencarian penuh judul/isi/tag (multi-kata & frasa via PostgreSQL FTS, fallback substring `ILIKE`), filter tipe, tag, favorit, arsip, trash; sortir terbaru/terlama/judul A–Z/terakhir diperbarui; sinkronisasi filter ke URL.
- **PWA:** Manifest installable, tombol **Pasang** (jika didukung browser), service worker yang meng-cache shell aplikasi untuk mode offline, banner status offline, dan banner pembaruan versi. Data `/api/*` selalu network-only dan tidak pernah di-cache.
- **Bookmarklet:** Dialog berisi tautan yang bisa di-drag atau kode untuk disalin; membuka tab Vault dengan dialog tambah terisi URL dan judul halaman sumber.
- **Shortcut Keyboard:** Pintasan `/`, `n`, `1`–`4`, `b`, dan `?` beserta dialog bantuan pintasan.
- **Batasan Offline:** Shell/UI tetap tampil dari cache saat offline, tetapi memuat, mencari, menyimpan, mengubah, atau menghapus data tetap memerlukan koneksi ke backend.
- **Paginasi:** Halaman awal 20 item, tombol **Muat lebih banyak**, status jumlah "Menampilkan X dari Y item", reset ke halaman pertama saat filter/view/sort berubah.
- **Manajemen Tag:** Dialog kelola tag untuk ganti nama, merge tag yang sudah ada, dan melepas tag dari semua item dengan konfirmasi inline.
- **Sampah (Soft Delete):** Hapus biasa memindahkan item ke sampah; dari tampilan Sampah item dapat dipulihkan atau dihapus permanen lewat dialog konfirmasi.
- **Backup JSON:** Ekspor seluruh data (termasuk arsip/sampah) ke file `vault-backup-YYYYMMDD.json`; impor dengan mode **Gabungkan** (`merge`) atau **Ganti semua** (`replace`).
- **Preview Bookmark:** Chip platform dari hostname; bookmark video menampilkan thumbnail 16:9 bila tersedia, dengan fallback panel platform.
- **Judul Otomatis:** Saat URL bookmark valid diisi, judul diambil otomatis lewat metadata link (tanpa menimpa ketikan manual).
- **Catatan & Bahasa:** Catatan bookmark tampil multi-baris (aman dari HTML); bahasa snippet tampil sebagai badge dan mengaktifkan syntax highlight ringan tanpa dependency.
- **Tema:** Mode terang, gelap, atau ikuti sistem; pilihan disimpan di `localStorage`. Tampilan memakai design system **Arsip Editorial** dengan font self-host dan palet kertas hangat (lihat bagian 7).
- **Edit & Hapus:** Perbarui item, hapus lewat dialog konfirmasi; API mendukung soft delete (trash), restore, dan hapus permanen.
- **Di luar scope:** Login/Register, autentikasi, sinkronisasi antar-perangkat, browser extension penuh, share publik.

## 3. Desain Database (PostgreSQL)

Skema dikelola dengan `node-pg-migrate` di `backend/migrations/`:
- `001_baseline` — membuat tabel `vault_items` secara idempoten (`IF NOT EXISTS`).
- `002_skema_baru` — menambahkan `updated_at`, `favorite`, `archived`, `deleted_at`, `language`, trigger `updated_at`, dan index.
- `003_catatan_bookmark` — menambahkan kolom `notes TEXT NULL` untuk catatan bookmark.
- `004_pencarian_penuh` — menambahkan kolom `search_vector tsvector`, trigger pengisian otomatis, backfill baris lama, dan index GIN untuk pencarian penuh.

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
| `search_vector` | `tsvector NULL` | Vektor pencarian penuh gabungan `title`, `content`, dan `tags` (dictionary `simple`) |

**Trigger:**
- `vault_items_set_updated_at` (`BEFORE UPDATE`) mengisi `updated_at = CURRENT_TIMESTAMP`.
- `vault_items_update_search_vector` (`BEFORE INSERT OR UPDATE OF title, content, tags`) mengisi `search_vector = to_tsvector('simple', title || content || array_to_string(tags, ' '))`. Memakai trigger (bukan generated column) karena `array_to_string(tags)` tidak memenuhi aturan `IMMUTABLE` PostgreSQL. Migrasi `004` juga melakukan backfill untuk baris lama.

**Index:**
- `idx_vault_items_tags_gin` — GIN pada `tags` untuk pencarian/filter tag.
- `idx_vault_items_deleted_created` — `(deleted_at, created_at DESC)` untuk daftar aktif/trash.
- `idx_vault_items_search_vector_gin` — GIN pada `search_vector` untuk pencarian penuh.

## 4. Endpoint REST API

Semua error dikembalikan dalam JSON `{ "error": "..." }`.

### Umum
- `GET /api/health` — cek status server, respons `{ "status": "ok" }`.
- Route `/api/*` yang tidak dikenal mengembalikan `404` JSON.
- Body JSON tidak valid → `400`, body terlalu besar (> `2mb`) → `413`.

### Items
- `GET /api/items` — daftar item (array JSON). Header `X-Total-Count` selalu berisi total baris yang cocok sebelum paginasi.
  - Query filter: `type=`, `tag=` (case-insensitive), `search=`, `favorite=true|false`, `archived=true|false`, `trashed=true|false`.
  - Semantik `search=`: setelah `trim`, cocok jika `search_vector @@ websearch_to_tsquery('simple', $n)` **OR** `title`/`content`/`tags` cocok substring `ILIKE '%$n%'` (case-insensitive). FTS mendukung multi-kata lintas kolom, frasa dalam tanda kutip (`"full text search"`), dan operator negasi (`-kata`); fallback `ILIKE` mempertahankan pencarian substring/parsial lama. Query kosong/spasi saja diabaikan. Karakter khusus seperti `"`, `-`, `:`, `'`, dan `()`, serta frasa tidak tertutup, ditangani `websearch_to_tsquery` tanpa error `500`. Pencarian digabung dengan filter view/tipe/tag/sort/paginasi dan tetap memengaruhi `X-Total-Count`.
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

- **Navigasi tampilan & sortir:** grup tampilan Aktif/Favorit/Arsip/Sampah (`#view-filter`, `state.filters.view`, URL `?view=`, default `active` tidak ditulis). Sejak Tahap 5 grup yang sama tampil sebagai navigasi vertikal di sidebar desktop/tablet dan bottom nav 5 slot di mobile ≤600px (bukan segmented control di area konten); `select#sort-filter` berisi Terbaru/Terlama/Judul A–Z/Terakhir diperbarui (`?sort=`, default `newest`). Perubahan filter/view/sort disinkronkan ke URL dan mereset paginasi. Di mobile, Tipe/Tag/Urutkan dibuka lewat tombol **Filter** dalam bottom sheet `#filter-sheet` yang tersinkron dengan kontrol sidebar desktop.
- **Paginasi:** `fetchItems` mengirim `limit=20` dan `offset`, membaca total dari `X-Total-Count`; tombol `#load-more` menambah kartu tanpa menghapus kartu lama, menampilkan status loading "Memuat…", error append inline/toast tanpa menghilangkan daftar, dan status "Menampilkan X dari Y item".
- **Aksi cepat kartu:** tombol favorit (`aria-pressed`, "Tandai favorit"/"Hapus dari favorit") dan arsip ("Arsipkan"/"Kembalikan dari arsip") memakai `PATCH /api/items/:id`; tombol dinonaktifkan saat request, menampilkan toast sukses/gagal, refresh daftar & metadata tag, dan memindahkan fokus ke heading bila kartu hilang dari daftar.
- **Sampah & dialog hapus:** view Sampah hanya menampilkan aksi **Pulihkan** (`POST /api/items/:id/restore`, toast "Item dipulihkan dari sampah.") dan **Hapus permanen** (`DELETE ...?permanent=true`). Dialog hapus punya dua mode: hapus biasa ("Pindahkan ke sampah?", hint "Item masih bisa dipulihkan dari Sampah.") dan permanen ("Hapus permanen item?", hint "Tindakan ini tidak dapat dibatalkan.").
- **Catatan bookmark:** field `#field-notes` (`textarea#item-notes`, maks. 1000 karakter) hanya tampil untuk bookmark; kata kunci `notes` masuk snapshot dirty guard dan payload simpan (`null` bila kosong), tampil di kartu sebagai `p.item-notes` via `textContent` dengan `white-space: pre-wrap`.
- **Bahasa snippet:** field `#field-language` (`input#item-language`, maks. 30 karakter + `datalist` saran) hanya tampil untuk snippet; badge `.item-language` tampil di kartu bila terisi; bookmark mengirim `language: null`.
- **Syntax highlight:** `frontend/js/highlight.js` highlighter ringan tanpa dependency untuk `js`, `ts`, `json`, `html`, `css`, `sql`, `python`, `bash` (termasuk alias umum). Token dibuat sebagai node DOM `<span class="tok-...">` dengan `textContent` sehingga aman dari XSS; bahasa kosong/tidak dikenal dirender teks polos. Tombol Copy tetap menyalin konten mentah; collapse/expand tetap berlaku untuk kode panjang.
- **Manajemen tag:** tombol "Kelola tag" di footer popover tag membuka dialog `#tag-manager-dialog` berisi daftar tag + jumlah item dari `GET /api/tags`. Mendukung rename inline, merge otomatis bila nama baru sudah ada, validasi kosong/koma, error inline/busy/toast, konfirmasi hapus inline (bukan `window.confirm`), sinkronisasi filter tag aktif bila di-rename/dihapus, serta focus trap/Escape/klik backdrop.
- **Export/Import JSON:** tombol **Ekspor** di header memanggil `GET /api/backup/export` lalu mengunduh `vault-backup-YYYYMMDD.json` via Blob; tombol **Impor** membuka `#import-dialog` dengan file input JSON, mode `merge` (default)/`replace` beserta peringatan replace, validasi file/format dan error inline, busy state, toast jumlah item, refresh daftar + metadata tag, dan fokus heading setelah sukses.

## 6. Fitur Frontend Tahap 4 (PWA, Bookmarklet, Shortcut, Pencarian Penuh)

Semua fitur baru tetap Vanilla JS ES module tanpa bundler, satu file `style.css`, konsisten di tema terang/gelap, dan responsif di mobile 320/390 tanpa overflow horizontal. Daftar `PRECACHE_URLS` dan `CACHE_VERSION` di `frontend/sw.js` wajib diperbarui setiap kali modul JS baru ditambahkan.

### Pencarian penuh di UI
- Kolom `#search-input` mengirim `search=` ke `GET /api/items` dengan debounce dan menyinkronkan nilai ke query URL `?q=`.
- Mendukung multi-kata lintas judul/isi/tag, frasa bertanda kutip, negasi `-`, dan substring/parsial lama. State kosong menampilkan ajakan reset filter; karakter khusus tidak memicu error.

### PWA (manifest, service worker, banner, pemasangan)
- `frontend/manifest.webmanifest` berisi `name`, `short_name`, `description`, `lang: "id"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `background_color`, `theme_color`, ikon 192/512 (`purpose: "any"`) dan 512 (`purpose: "maskable"`). `index.html` memuat `<link rel="manifest">`, favicon, dan `apple-touch-icon`; Express menyajikan `.webmanifest` sebagai `application/manifest+json`.
- Service worker `/sw.js` didaftarkan hanya jika browser mendukung dan berada di secure context (`localhost` dianggap secure). `/sw.js` disajikan dengan `Cache-Control: no-cache`.
- **Cakupan cache offline:** precache eksplisit shell `/`, `/index.html`, `/style.css`, `/manifest.webmanifest`, seluruh ikon, keempat font WOFF2 self-host di `/fonts/`, dan semua modul `js/*.js` (termasuk `pwa.js`, `bookmarklet.js`, `shortcuts.js`, `header-menu.js`, `filter-sheet.js`). Navigasi memakai strategi network-first dengan fallback `/index.html`/`/` saat offline; aset statis same-origin memakai cache-first.
- **Network-only:** request `/api/*`, request cross-origin, dan `/sw.js` tidak di-intercept atau di-cache service worker. Aktivasi SW membersihkan cache versi lama dan memanggil `clients.claim()`. `skipWaiting()` hanya dipicu lewat pesan `SKIP_WAITING` dari halaman.
- **Banner offline (`#offline-banner`):** tampil saat `navigator.onLine === false` atau event `offline`, tersembunyi saat `online` kembali. Teks menjelaskan bahwa tampilan tersedia tetapi data memerlukan koneksi.
- **Banner pembaruan (`#update-banner`):** muncul ketika SW baru berstatus `installed`/waiting saat halaman sudah dikontrol SW lama. Tombol `#update-reload` mengirim `{ type: 'SKIP_WAITING' }`, lalu halaman reload sekali saat `controllerchange`.
- **Tombol Pasang (`#install-app`):** tersembunyi default; event `beforeinstallprompt` di-`preventDefault` dan menampilkan tombol. Klik memanggil `prompt()`/`userChoice` lalu menyembunyikan tombol; event `appinstalled` menyembunyikan tombol dan menampilkan toast "Aplikasi berhasil dipasang.". Tombol tidak tampil di mode standalone atau browser tanpa dukungan.
- **Batasan offline:** hanya shell/UI yang tersedia offline. Memuat daftar, mencari, menyimpan, mengubah, menghapus, atau sinkronisasi data tetap membutuhkan koneksi; kegagalan API ditampilkan sebagai state error dengan tombol **Coba lagi**, bukan data basi dari cache. Tidak ada antrean penulisan offline.

### Bookmarklet
- Tombol header `#open-bookmarklet` dan shortcut `b` membuka dialog `#bookmarklet-dialog` berisi tautan yang dapat di-drag (`draggable="true"`), textarea kode, tombol salin dengan umpan balik, dan petunjuk.
- Kode dibuat dari `window.location.origin` saat ini dan membuka `${origin}/?add=1&url=<location.href>&title=<document.title>` di tab baru.
- Saat aplikasi dimuat, `consumePendingAddFromUrl()` membaca parameter `add`, `url`, dan `title` **sebelum** `applyFiltersFromUrl()`. Parameter tersebut selalu dihapus dari URL dengan `history.replaceState` sambil mempertahankan parameter filter lain (`q`, `type`, `tag`, `view`, `sort`) dan hash.
- Jika `add=1`, URL divalidasi hanya `http`/`https`; URL tidak aman diabaikan tanpa membuka dialog. Judul di-trim dan dipotong maksimal 150 karakter. Dialog tambah terbuka dalam mode bookmark dengan URL dan judul terisi melalui properti `.value`; judul prefill dianggap manual (`state.titleManual = true`) sehingga autofill judul tidak menimpanya. Snapshot dirty guard diambil setelah prefill.

### Shortcut keyboard & dialog bantuan
Shortcut global aktif hanya saat fokus tidak di `input`/`textarea`/`select`/`contenteditable`, tidak ada `<dialog open>`, tanpa modifier Ctrl/Meta/Alt, bukan key repeat, dan bukan komposisi IME. Tombol `#shortcuts-open` dan shortcut `?` membuka dialog `#shortcuts-dialog` (focus trap, Escape, klik backdrop, fokus kembali ke pembuka).

| Tombol | Aksi |
| :--- | :--- |
| `/` | Fokus ke kolom pencarian `#search-input` |
| `n` | Buka dialog tambah item |
| `1` | Pindah ke tampilan Aktif |
| `2` | Pindah ke tampilan Favorit |
| `3` | Pindah ke tampilan Arsip |
| `4` | Pindah ke tampilan Sampah |
| `b` | Buka dialog bookmarklet |
| `?` | Buka dialog bantuan pintasan |
| `Ctrl`/`⌘` + `Enter` (di form) | Simpan item |

Perpindahan tampilan lewat shortcut memanggil `setView(view)` sehingga state, kontrol, URL, dan paginasi ikut diperbarui/reset.

## 7. Design System — Arsip Editorial (Tahap 5)

Tahap 5 memperbarui tampilan frontend dengan arah visual **Arsip Editorial**: kanvas kertas hangat, tinta gelap, aksen biru tinta yang hemat, pemisah halus, tanpa shadow tebal dan tanpa pill di semua tempat. Tidak ada perubahan API, database, atau dependency baru; `style.css` tetap satu file.

### 7.1 Tipografi self-host & skala teks
- Font disimpan lokal sebagai WOFF2 di `frontend/fonts/` (tanpa request ke Google Fonts) dan ikut di-precache service worker:
  - **Instrument Sans** variable (`instrument-sans-variable.woff2`, bobot 400–600) untuk UI/body.
  - **Instrument Serif** regular & italic (`instrument-serif-regular.woff2`, `instrument-serif-italic.woff2`, bobot 400) untuk brand dan heading.
  - **JetBrains Mono** variable (`jetbrains-mono-variable.woff2`, bobot 400–600) untuk URL dan kode.
- `@font-face` memakai subset latin, `font-display: swap`, dan fallback stack sistem yang aman; `index.html` mem-preload font kritis (Instrument Sans dan Instrument Serif regular). Lisensi ada di `frontend/fonts/OFL.txt`.
- Skala teks: base **15px/1.6**, teks sekunder **14px**, label form **13px**, meta **12.5–13px**, judul item **18px/1.35** sans 600, heading section **26–28px** serif, kode **13.5px/1.65** JetBrains Mono. Bobot dibatasi 400/500/600; tanggal dan jumlah memakai `font-variant-numeric: tabular-nums`.

### 7.2 Palet warna (token CSS)
Token didefinisikan di `:root` (terang) dan `:root[data-theme="dark"]` (gelap) pada `frontend/style.css`.

| Token | Terang | Gelap | Peran |
| :--- | :--- | :--- | :--- |
| `--canvas` | `#f4efe6` | `#151412` | Latar halaman kertas hangat |
| `--surface` | `#fbf8f2` | `#1d1b18` | Permukaan kartu, header, dialog, sheet |
| `--surface-subtle` | `#efe8dc` | `#181613` | Hover/kolom tenang |
| `--border` / `--border-strong` | `#ded5c6` / `#c9bfae` | `#38332c` / `#4c463c` | Hairline dan batas kontrol |
| `--text` | `#201d18` | `#ede7db` | Teks utama |
| `--text-muted` | `#625b50` | `#b7ae9f` | Teks sekunder |
| `--text-faint` | `#6b6255` | `#9c9383` | Meta/label halus |
| `--primary` / `--primary-soft` | `#234e70` / `#e5eaed` | `#9cbfd8` / `#1d2a33` | Aksen biru tinta & latar lembut |
| `--danger` | `#9c3b2e` | `#e4a095` | Aksi destruktif terukur |
| `--success` | `#3c6b48` | `#9ac5a4` | Status sukses |
| `--warning` | `#86581c` | `#dec087` | Peringatan |

Token `--tok-*` untuk syntax highlight disesuaikan agar menyatu di kedua tema. Warna `theme-color` disamakan di inline script `<head>`, `js/theme.js`, dan `manifest.webmanifest` (`#fbf8f2` terang, `#1d1b18` gelap). Radius memakai skala kecil 4/8/12px, spacing kelipatan 4px, shadow nyaris rata, dan focus ring 2px dengan offset 2px.

### 7.3 Layout & navigasi responsif
- **Desktop & tablet (>600px, termasuk 1280px dan 768px):** grid **sidebar filter di kiri + area daftar di kanan**. Sidebar sticky di bawah header berisi navigasi vertikal **Tampilan** (`#view-filter`: ikon + label Aktif/Favorit/Arsip/Sampah, item aktif berlatar biru tinta lembut dengan indikator garis kiri, dipisahkan hairline dari kelompok filter), lalu Tipe, Tag, dan Urutkan. Pencarian berada di area utama di atas grid; header berisi brand, pemilih tema, tombol primer **Tambah item**, dan menu utilitas **Lainnya** (Pasang aplikasi, Bookmarklet, Ekspor, Impor, Pintasan keyboard).
- **Mobile (≤600px, diuji di 390px & 320px):** layout first-class, bukan turunan desktop. Header ringkas tanpa tombol Tambah (disembunyikan agar tidak duplikat), pencarian di atas, tombol **Filter** dengan indikator jumlah filter aktif. Tampilan dipindah ke **bottom nav fixed 5 slot** berurutan **Aktif · Favorit · Tambah · Arsip · Sampah**; tombol **Tambah** di tengah (`#open-add-mobile`) target sentuh ≥48px memanggil dialog tambah yang sama, indikator aktif tipis, memakai `env(safe-area-inset-bottom)`, dan konten utama diberi padding bawah agar item terakhir tidak tertutup. Breakpoint 601px kembali ke sidebar tanpa bottom nav.
- **Pola mobile:** menu utilitas, bottom sheet filter (`#filter-sheet`), modal, dan menu aksi kartu tiga titik memakai permukaan kertas, hairline, `100dvh`/`max-height: 92dvh`, scroll internal, padding `env(safe-area-inset-bottom)`, dan input 16px agar tidak memicu zoom iOS. Perubahan filter di sheet langsung diterapkan tanpa menutup paksa sheet; Tipe/Tag/Urutkan tetap sinkron dengan kontrol sidebar desktop.
- **Kartu item mobile:** aksi utama (Buka link/Copy) + ikon favorit/arsip inline, sedangkan Edit/Hapus/aksi sekunder lain masuk menu tiga titik sesuai view (Sampah: Pulihkan/Hapus permanen) yang tetap memakai dialog konfirmasi lama.

### 7.4 Aturan komponen & aksesibilitas
- Kartu item berupa baris editorial datar: tanpa radius/shadow, pemisah garis tipis atas-bawah, hover latar sangat halus, padding lega. Badge kaku diganti meta tenang (ikon + label kecil), platform/bahasa inline, tanggal `tabular-nums`, URL monospace tanpa kotak, tag berupa tautan `#tag` tanpa pill, catatan memakai aturan kiri tipis, blok kode memakai permukaan kontras dengan token highlight; preview video tetap 16:9 maks. 440px.
- Modal/dialog memakai permukaan kertas, garis tipis, heading serif, footer aksi tenang, dan aksen danger terukur untuk konfirmasi destruktif; ID elemen dan alur fokus tidak berubah. Input nyaman di desktop dan 16px di mobile.
- Aksesibilitas: skip link ke konten utama, urutan fokus logis, focus ring konsisten, target sentuh ≥44px (≥48px untuk bottom nav), dialog dengan focus trap, `Escape`, klik backdrop, dan fokus kembali ke pemicu; tidak memakai `window.confirm`.
- Teks/pesan UI, toast, dan error tetap **Bahasa Indonesia**.

### 7.5 Sistem motion & micro-interaction
- Token durasi/easing: `--duration-fast: 110ms` (hover/focus/ikon), `--duration-base: 170ms` (menu/popover/indikator), `--duration-slow: 240ms` (dialog/bottom sheet), easing `cubic-bezier(0.22, 1, 0.36, 1)` tanpa overshoot.
- Keyframes terpusat di `style.css`: `popover-in` (menu/popover fade + geser vertikal 4px), `modal-in` (dialog desktop fade/scale 0.985 + geser 4px), `sheet-in` dan `backdrop-in` (bottom sheet naik 16–20px + backdrop fade), `toast-in` (fade + geser 8px), `copy-label-in` (crossfade teks/ikon Copy ke centang), `skeleton-reveal`/`skeleton-shimmer` (skeleton hanya tampil jika loading lambat >150ms), `title-fetch-spin`, serta indikator bottom nav dan feedback tekan tombol Tambah tengah `scale(0.97)` ±90ms.
- Hanya `transform`/`opacity` yang dianimasikan; hover/focus hanya mengubah warna/background/border/fill ikon tanpa lift/shadow. Tidak ada stagger daftar, animasi warna massal saat ganti tema, atau animasi tinggi baris saat item dihapus.
- `prefers-reduced-motion: reduce` mematikan durasi/delay animasi & transisi (0.01ms), menghapus transform tekan dan shimmer skeleton, serta menyisakan perubahan instan/opacity singkat.

## 8. Konfigurasi Environment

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

## 9. Pengujian

- Runner: `node:test` (bawaan Node.js) + `supertest`.
- Database test terpisah: `bookmark_vault_test` (bisa diganti via `TEST_PGDATABASE`). Script `npm test` membuat DB test bila belum ada dan menjalankan migrasi sebelum tes.
- Cakupan: validasi/CRUD lama, field baru, catatan bookmark (`notes`), bahasa snippet (`language`), `PATCH` parsial, filter/sort/paginasi, trash/restore/hapus permanen, endpoint tag, export/import backup JSON (validasi, merge, replace, rollback), pencarian penuh FTS + fallback `ILIKE` (skema `search_vector`/trigger/index GIN, multi-kata, frasa, substring, karakter khusus, negasi, trigger update, kombinasi filter/paginasi), aset statis PWA (manifest, ikon, font self-host WOFF2 `font/woff2`, `index.html`, header `/sw.js`), serta validasi dan parser `link-preview` tanpa jaringan.
- Frontend check `cd frontend && npm run check` menjalankan `node --check sw.js js/*.js`.
- CI: `.github/workflows/ci.yml` menjalankan `npm ci` dan `npm test` dengan service PostgreSQL 16, serta `npm run check` di `frontend/` untuk memeriksa sintaks service worker dan modul JavaScript.
- Laporan QA Tahap 5 tersedia di `QA-REPORT-V4.md` (Tahap 4 di `QA-REPORT-V3.md`, Tahap 3 di `QA-REPORT-V2.md`).

## 10. Struktur Folder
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
│   │   ├── 003_catatan_bookmark.js
│   │   └── 004_pencarian_penuh.js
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
│   │   ├── search.test.js
│   │   ├── static-pwa.test.js
│   │   ├── tags.test.js
│   │   └── trash.test.js
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── manifest.webmanifest  # manifest PWA
│   ├── sw.js                 # service worker (cache shell & font, API network-only)
│   ├── fonts/                # font self-host WOFF2 (Instrument Sans/Serif, JetBrains Mono) + OFL.txt
│   ├── icons/
│   │   ├── icon.svg
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon-maskable-512.png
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
│       ├── filters.js        # cari, filter tipe/tag, popover, chip, setView, sinkron URL
│       ├── tags.js           # metadata tag global (counts & knownTags)
│       ├── item-form.js      # modal tambah/edit, validasi, catatan/bahasa, tag, dirty guard
│       ├── title-autofill.js # autofill judul bookmark & tombol "Ambil judul"
│       ├── highlight.js      # syntax highlight ringan tanpa dependency
│       ├── tag-manager.js    # dialog kelola tag (rename/merge/hapus)
│       ├── backup.js         # UI export/import backup JSON
│       ├── delete-dialog.js  # dialog hapus (sampah/permanen) & confirmDeleteItem
│       ├── pwa.js            # registrasi SW, banner offline/pembaruan, tombol pasang
│       ├── bookmarklet.js    # dialog bookmarklet & consumePendingAddFromUrl
│       ├── shortcuts.js      # shortcut keyboard & dialog bantuan
│       ├── header-menu.js    # menu utilitas header (bottom sheet di mobile)
│       └── filter-sheet.js   # bottom sheet filter mobile
├── docker-compose.yml
├── init.sql
├── README.md
├── SPEC.md
├── TASK.md
├── QA-REPORT-V2.md
├── QA-REPORT-V3.md
├── QA-REPORT-V4.md
└── .gitignore
```
