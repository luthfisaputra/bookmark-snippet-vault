# TASKS: Bookmark & Snippet Vault

> Aturan untuk AI Agent: Kerjakan **1 task saja** per sesi/prompt. Setelah selesai, jelaskan cara mengujinya dan tunggu konfirmasi sebelum lanjut ke task berikutnya.

## Fase 1: Setup & Database
- [x] **1.1** Buat struktur folder `backend/src/routes/` dan `frontend/` serta file `.gitignore` (`node_modules`, `.env`)
- [x] **1.2** Jalankan `npm init -y` di `backend/` dan install `express`, `pg`, `cors`, `dotenv`
- [x] **1.3** Buat file `init.sql` berisi query `CREATE TABLE vault_items` (dengan kolom `tags TEXT[]`)
- [x] **1.4** Jalankan container PostgreSQL, buat database, lalu eksekusi `init.sql` (verifikasi tabel muncul di Beekeeper Studio)
- [x] **1.5** Buat `backend/.env` berisi `PORT` dan kredensial koneksi PostgreSQL

## Fase 2: Backend API (Express.js)
- [x] **2.1** Buat `backend/src/db.js` untuk konfigurasi Pool `pg` + fungsi tes koneksi singkat
- [x] **2.2** Buat `backend/src/server.js` berisi server Express dasar dengan endpoint tes `GET /api/health` (cek status JSON)
- [x] **2.3** Buat `POST /api/items` di `backend/src/routes/items.js` (termasuk validasi input kosong & konversi tag ke array)
- [x] **2.4** Buat `GET /api/items` (ambil semua data dulu, urutkan dari terbaru)
- [x] **2.5** Tambahkan fitur filter di `GET /api/items` untuk `?type=`, `?tag=` (pakai `= ANY(tags)`), dan `?search=`
- [x] **2.6** Buat `GET /api/items/:id` (tangani juga error `404` jika ID tidak ditemukan)
- [x] **2.7** Buat `PUT /api/items/:id` untuk edit data (tangani validasi & error `404`)
- [x] **2.8** Buat `DELETE /api/items/:id` untuk hapus data (tangani error `404`)

## Fase 3: Frontend UI (HTML, CSS, Vanilla JS)
- [x] **3.1** Buat kerangka `frontend/index.html` (form tambah, kolom search/filter, wadah daftar item)
- [x] **3.2** Buat `frontend/style.css` tema minimalis putih-biru (fokus keterbacaan teks & blok kode)
- [x] **3.3** Di `frontend/app.js`, panggil `GET /api/items` dan tampilkan daftar item (tampilkan status *loading* & state kosong)
- [x] **3.4** Sambungkan form tambah item ke `POST /api/items` (langsung refresh daftar setelah berhasil)
- [x] **3.5** Tambahkan tombol *Copy* sekali klik (khusus snippet) dengan feedback "Copied!" dan tombol buka link (bookmark)
- [x] **3.6** Sambungkan kolom pencarian & filter tipe/tag ke `GET /api/items?...`
- [x] **3.7** Tambahkan fitur *Edit* (isi ulang form / mode edit → `PUT /api/items/:id`)
- [x] **3.8** Tambahkan tombol *Hapus* dengan konfirmasi singkat → `DELETE /api/items/:id`

## Fase 4: Uji Coba & Polish
- [x] **4.1** Uji kasus tepi (*edge case*): input kosong, tag berspasi/duplikat, dan matikan DB sebentar untuk cek pesan error UI
- [x] **4.2** Rapikan `README.md` singkat berisi cara instalasi & menjalankan project di lokal

---

# REDESIGN UI/UX (Tahap 1–5)

> **Konteks & aturan kerja:**
> - Fokus pengerjaan di frontend; penyesuaian backend/API diizinkan, tetapi **tanpa perubahan database**.
> - Kerjakan **per tahap** dan tunggu konfirmasi user sebelum lanjut ke tahap berikutnya.
> - Komunikasi dalam bahasa Indonesia.
> - Fondasi redesign yang sudah selesai sebelumnya: modal tambah/edit, daftar satu kolom, toolbar filter dengan sinkronisasi URL, dialog hapus kustom `#delete-dialog`, dirty guard `#discard-prompt`, toast terpusat, fokus heading daftar setelah simpan/hapus, dan error handler JSON 404/400/413/500 di backend.

## Tahap 1: Mode Gelap
- [x] Sediakan 3 pilihan tema: **Ikuti sistem / Terang / Gelap**
- [x] Pasang skrip tema inline di `<head>`, `meta color-scheme`, dan `#theme-color-meta` agar tidak terjadi flash tema saat halaman dimuat
- [x] Buat picker `#theme-picker` / `#theme-button` / `#theme-menu` yang aksesibel (tutup dengan Escape, klik luar, dan focusout)
- [x] Simpan pilihan di `localStorage['vault-theme']` dan sinkronkan dengan perubahan tema OS serta antar-tab
- [x] Tambahkan token warna dark di `frontend/style.css`

## Tahap 2: API Metadata Link (Backend)
- [x] Buat endpoint `GET /api/link-preview?url=…` (mount di `/api/link-preview`)
- [x] Respons sukses berisi `requestedUrl`, `finalUrl`, `title`, `siteName`, `kind` (`video`/`website`), `provider` (`youtube`/`vimeo`/`dailymotion`/`null`), dan `thumbnailUrl`
- [x] Implementasi tanpa dependency/API key baru
- [x] Validasi hanya `http`/`https`, blokir alamat lokal/privat, validasi DNS dan pin koneksi ke IP publik
- [x] Batasi redirect maksimal 3, timeout ±5 detik, batasi ukuran respons (HTML maks. 512 KB, oEmbed maks. 128 KB), hanya `content-type` HTML/JSON dan `content-encoding: identity`
- [x] Coba oEmbed YouTube/Vimeo/Dailymotion lebih dulu dengan budget 2,5 detik, lalu fallback ke metadata halaman; thumbnail oEmbed divalidasi publik
- [x] Cache memori 10 menit dengan maksimal 200 entri
- [x] Kembalikan error JSON yang konsisten; 13 tes backend deterministik PASS

## Tahap 3: Preview Bookmark di Frontend
- [x] Deteksi platform dari hostname dan tampilkan chip platform: YouTube, Vimeo, Dailymotion, GitHub, GitLab, Medium, Stack Overflow, MDN, Figma, X, Instagram, TikTok, Facebook, Reddit, LinkedIn, Wikipedia, npm, CodePen, Dribbble, Behance, Notion; fallback ke domain tanpa `www.`
- [x] Bookmark video menampilkan thumbnail bila memungkinkan; non-video menampilkan platform sumbernya
- [x] YouTube memakai thumbnail langsung dari ID video tanpa memanggil API
- [x] Vimeo/Dailymotion memakai panel platform berikon play lalu thumbnail dari API/oEmbed; platform video lain mencoba metadata halaman lalu fallback
- [x] Thumbnail gagal dimuat atau metadata gagal → panel fallback platform berikon play
- [x] Non-video dan situs yang memblokir metadata (mis. TikTok/Instagram/X/Facebook) cukup menampilkan chip platform
- [x] Preview video berasio 16:9 dengan lebar maks. 440px, `loading="lazy"`, `referrerpolicy="no-referrer"`, `alt=""`, dan URL thumbnail hanya `http`/`https`
- [x] Cache klien: 10 menit untuk sukses, 60 detik untuk gagal, timeout request 8 detik; metadata tidak disimpan ke DB
- [x] Styling chip platform, preview, dan fallback untuk tema terang/gelap
- [x] QA 12 skenario Playwright PASS (chip/fallback domain, YouTube tanpa API, Vimeo panel→API, video lain via metadata halaman, thumbnail rusak fallback, non-video/blokir hanya chip, cache klien, rasio 16:9 & maks. 440px, tema light/dark, mobile 390/320 tanpa overflow, tanpa error JS)

## Tahap 4: Judul Otomatis dari Link
- [x] Saat URL bookmark valid diisi/ditempel di form tambah/edit, panggil `GET /api/link-preview?url=…`
- [x] Isi judul otomatis hanya jika judul masih kosong atau belum diubah manual; ketikan manual user tidak boleh ditimpa
- [x] Tampilkan status **"Mengambil judul…"** dan error inline yang non-blocking saat gagal
- [x] Abaikan respons lama jika URL berubah
- [x] Di mode edit, jangan menimpa judul lama secara otomatis; sediakan aksi eksplisit **"Ambil judul"**
- [x] Pastikan dirty guard mendeteksi perubahan judul hasil autofill

## Tahap 5: QA Menyeluruh
- [x] Uji autofill judul, aksi eksplisit di mode edit, status loading/error, dan pengabaian respons lama
- [x] Uji dirty guard serta regresi Task 2–5 (modal tambah/edit, daftar, filter, dialog hapus, toast, error handling)
- [x] Uji tampilan dan interaksi pada tema terang/gelap serta mobile 390/320 tanpa overflow horizontal
- [x] Pastikan route backend `/api/link-preview` aktif, tidak ada error JavaScript, lalu buat screenshot dan laporan QA

---

# V2: FONDASI & PRODUKTIVITAS

> **Konteks & aturan kerja:**
> - Produk v2 tetap **single-user lokal** (tanpa login/auth, tanpa sync antar perangkat, tanpa browser extension penuh).
> - Dikerjakan **bertahap: fondasi dulu, baru produktivitas**. Kerjakan **1 task per sesi/prompt**, jelaskan cara mengujinya, lalu tunggu konfirmasi sebelum lanjut.
> - Komunikasi dalam bahasa Indonesia.
> - Peta besar v2: Tahap 0–1 (fondasi, dirinci di bawah) → Tahap 2 (modularisasi frontend) → Tahap 3 (produktivitas: favorit, arsip, trash UI, sort/paginasi, manajemen tag, export/import, highlight snippet, catatan bookmark) → Tahap 4 (PWA, bookmarklet, shortcut keyboard, opsional full-text search, QA).
> - **Keputusan yang sudah disepakati:**
>   - Tool migrasi database: **`node-pg-migrate`** di `backend/migrations/`.
>   - `DELETE /api/items/:id` memakai **soft delete** (pindah ke trash), tersedia restore dan hapus permanen via `?permanent=true`.
> - Perubahan API di Tahap 1 harus **backward-compatible** dengan frontend v1; fitur baru baru dikonsumsi UI di Tahap 3.

## Tahap 0: Rapikan Cara Jalan
- [x] **0.1 Satu origin** — Mount `frontend/` lewat `express.static` di `backend/src/server.js`; ubah `API_BASE_URL` di `frontend/app.js` dari `http://localhost:3000/api` menjadi `/api` (relatif). Hapus `cors()` terbuka, ganti opsional `CORS_ORIGIN` via env untuk mode dev `python3 -m http.server`. Pastikan route 404 JSON `/api/*` tetap berfungsi dan tidak tertimpa static.
- [x] **0.2 Validasi config** — Modul config kecil yang gagal cepat dengan pesan jelas jika `PGHOST`/`PGDATABASE`/`PGUSER` kosong atau `PORT` tidak valid. Update README: cukup `cd backend && node src/server.js`, buka `http://localhost:3000`.
- [x] **0.3 Docker Compose + env** — Buat `backend/Dockerfile` (node:22-alpine) dan `docker-compose.yml` berisi service `db` (Postgres + volume + healthcheck `pg_isready`) dan `backend` (`depends_on: condition: service_healthy`, menjalankan migrasi lalu server). Tambah `backend/.env.example`. Update README dengan alternatif `docker compose up`.

## Tahap 1: Fondasi Data & Kualitas
- [x] **1.1 Tooling migrasi** — Pasang `node-pg-migrate` di `backend/`; folder `backend/migrations/`; script npm `migrate:up`, `migrate:down`, `migrate:create`. Migrasi `001_baseline` menyamakan skema `init.sql` secara idempoten (`IF NOT EXISTS`) agar DB lama maupun baru aman. `init.sql` digantikan pointer ke migrasi; README diperbarui.
- [x] **1.2 Skema baru** (migrasi `002`):
  - `updated_at TIMESTAMPTZ NOT NULL` + trigger `BEFORE UPDATE`; backfill baris lama = `created_at`
  - `favorite BOOLEAN NOT NULL DEFAULT false`
  - `archived BOOLEAN NOT NULL DEFAULT false`
  - `deleted_at TIMESTAMPTZ` (soft delete)
  - `language VARCHAR(30)` (khusus snippet)
  - Index GIN untuk `tags`, plus index `(deleted_at, created_at DESC)`
- [x] **1.3 Perluasan API** (tetap kompatibel dengan frontend v1):
  - `POST/PUT /api/items`: terima `favorite`, `archived`, `language` opsional; `PUT` tanpa field baru = nilai lama tidak berubah
  - `GET /api/items`: filter `favorite=`, `archived=`, sortir `sort=newest|oldest|title|updated` (default `newest`), `limit`/`offset` opsional dengan total di header `X-Total-Count`; default sembunyikan item terhapus/terarsip
  - Trash: `DELETE /api/items/:id` memindahkan ke sampah, `POST /api/items/:id/restore`, `DELETE /api/items/:id?permanent=true`, `GET /api/items?trashed=true`
  - Tag: `GET /api/tags` (daftar + jumlah), `PUT /api/tags/:name` rename/merge, `DELETE /api/tags/:name` lepas dari semua item
- [x] **1.4 Test & CI** — Pisahkan `app.js` (tanpa `listen`) dari `server.js`; pasang `node:test` + `supertest`, DB test terpisah, script `npm test` nyata (bukan placeholder). Cakupan: validasi/CRUD lama, field baru, filter/sort/paginasi, trash, endpoint tag, validasi & parser `link-preview` tanpa jaringan. Workflow GitHub Actions dengan service Postgres.
- [x] **1.5 Dokumentasi** — Perbarui `SPEC.md` (skema + endpoint), README (cara migrasi, test, docker compose), dan deskripsi fitur.

**Urutan pengerjaan:** 0.1 → 0.2 → 1.1 → 0.3 (compose butuh script migrasi) → 1.2 → 1.3 → 1.4 → 1.5.

## Tahap 2: Modularisasi Frontend

> **Konteks & aturan kerja:**
> - Tujuan: memecah `frontend/app.js` (±2.519 baris) menjadi modul ES sebelum fitur Tahap 3 ditambahkan, **tanpa mengubah perilaku UI, teks, ID elemen, maupun atribut aksesibilitas**.
> - Tetap Vanilla JS + ES module native (`<script type="module">`) yang disajikan Express; **tanpa framework dan tanpa bundler**.
> - Semua modul tanpa side effect saat diimpor; inisialisasi lewat fungsi `init*()` yang dipanggil `main.js`.
> - Hindari circular import: gunakan callback/event delegation yang dirangkai di `main.js`.
> - Pertahankan skrip tema inline di `<head>` `index.html` untuk mencegah flash tema.
> - `style.css` tetap satu file; pemecahan CSS ditunda sampai benar-benar dibutuhkan.
> - Kerjakan **1 task per sesi**, pastikan aplikasi tetap berjalan setelah tiap task, lalu tunggu konfirmasi.
>
> **Struktur target (flat `frontend/js/`):**
> ```text
> frontend/
> ├── index.html
> ├── style.css
> ├── package.json          # hanya {"type":"module"} untuk cek sintaks
> └── js/
>     ├── main.js           # entry: import & init semua fitur
>     ├── dom.js            # referensi elemen DOM terpusat
>     ├── state.js          # state bersama
>     ├── api.js            # endpoint + fetch wrapper (abort/timeout/error)
>     ├── utils.js          # helper murni: URL aman, format tanggal, parsing tag
>     ├── theme.js          # mode terang/gelap & sinkronisasi tema
>     ├── ui.js             # createIcon, showToast, copyText/clipboard
>     ├── dialogs.js        # focus trap, backdrop close, helper dialog
>     ├── preview.js        # deteksi platform, cache, preview video/link
>     ├── items.js          # fetch + render daftar, kartu, state block
>     ├── filters.js        # cari, filter tipe/tag, popover, chip, sinkron URL
>     ├── tags.js           # metadata tag global (counts & knownTags)
>     ├── item-form.js      # modal tambah/edit, validasi, input tag, dirty guard
>     ├── title-autofill.js # autofill judul bookmark & tombol "Ambil judul"
>     └── delete-dialog.js  # dialog hapus & confirmDeleteItem
> ```

- [x] **2.1 Fondasi modul, entry point & helpers inti** — Pindahkan `frontend/app.js` → `frontend/js/main.js`; ubah `index.html` memakai `<script type="module" src="js/main.js"></script>`; tambah `frontend/package.json` (`{"type":"module","private":true}`) agar `node --check` bisa memeriksa modul. Buat `js/dom.js` (semua `querySelector`/`querySelectorAll` terpusat), `js/state.js` (objek `state` + helper reset bila perlu), `js/utils.js` (`getSafeHttpUrl`, `formatItemDate`, `cleanTag`), dan `js/api.js` (konstanta `/api`, `fetchItems`, `createItem`, `updateItem`, `deleteItem`, `fetchLinkPreview` dengan AbortController/timeout serta pesan error yang sama seperti sekarang). Pastikan tidak ada variabel global implisit yang pecah di mode strict ES module. **Uji:** halaman termuat tanpa error console, `backend` test tetap lulus, semua fitur v1 masih berfungsi.
- [x] **2.2 Modul tema, UI dasar & dialog** — Buat `js/theme.js` (seluruh logika `vault-theme`, picker, sinkronisasi OS & antar-tab), `js/ui.js` (`createIcon`, `showToast`, `copyText` + timer feedback tombol salin), dan `js/dialogs.js` (`getFocusableElements`, `trapDialogFocus`, `addBackdropClose`). Pindahkan listener terkait ke fungsi `initTheme()`, `initThemeControls()`, dst. **Uji:** 3 pilihan tema, persistensi setelah reload, sinkron antar-tab, no flash; toast dan feedback "Tersalin" tetap sama.
- [x] **2.3 Modul preview link & daftar item** — Pecah `js/preview.js` (definisi platform, deteksi hostname, cache klien, request metadata, chip platform, preview video YouTube/Vimeo/Dailymotion, fallback thumbnail) dan `js/items.js` (kartu item, `createSnippetContent`, loading/empty/error state, `fetchItems`, `renderItems`, `setItemsStatus`, `focusItemsHeading`, tombol copy/buka link). Klik tag di kartu memakai callback `onTagSelect(tag)` yang disuntikkan dari `main.js` agar tidak impor melingkar dengan `filters.js`. **Uji:** chip/fallback domain, preview video & rasio 16:9, copy snippet, state kosong/loading/error, tombol "Coba lagi", klik tag pada kartu.
- [x] **2.4 Modul filter, sinkronisasi URL & metadata tag** — Pecah `js/filters.js` (pencarian + debounce, filter tipe, popover tag + pencarian tag, chip filter aktif, reset, sinkronisasi query URL, `popstate`) dan `js/tags.js` (`refreshTagMeta`, hitung `tagCounts`/`knownTags`, status loading/error). Karena `refreshTagMeta` memicu render opsi filter dan saran tag di form, hubungkan lewat callback/listener yang didaftarkan `main.js`. **Uji:** deep link URL (`q`, tipe, tag), back/forward browser, popover tag, chip, reset, state kosong hasil filter, dan `tags.js` tidak error saat endpoint gagal.
- [x] **2.5 Modul form item, autofill judul & dialog hapus** — Pecah `js/item-form.js` (validasi field, tukar field URL/kode, input tag + chip + saran, mode tambah/edit, snapshot dirty guard + `#discard-prompt`, simpan dengan error inline/retry, `startEditingItem`), `js/title-autofill.js` (`getValidBookmarkUrl`, loading/error inline, pengabaian respons lama, tombol **"Ambil judul"** di mode edit), dan `js/delete-dialog.js` (dialog hapus, busy state, error inline, retry). Gunakan helper dari `js/dialogs.js`. **Uji:** regresi autofill judul, dirty guard, tambah/edit bookmark & snippet, validasi, error simpan, dialog hapus + Escape/Batal/retry.
- [x] **2.6 Entrypoint akhir, cek sintaks & QA regresi penuh** — Rampingkan `js/main.js` sehingga hanya berisi import, wiring callback (`onTagSelect`, refresh tag, refresh daftar), dan pemanggilan `init*`; pastikan tidak ada duplikasi fungsi atau kode mati. Hapus `frontend/app.js` lama bila masih ada. Tambahkan daftar isi komentar di bagian atas `style.css` (opsional, tidak memecah file) dan script cek sintaks (`node --check js/*.js` via `frontend/package.json`) yang bisa dipanggil CI. Jalankan QA regresi menyeluruh seperti Tahap 5 sebelumnya (tema, preview, autofill, dirty guard, filter/URL, modal, hapus, toast, error state, mobile 390/320 tanpa overflow, 0 error JavaScript, route `/api/*` 404 JSON tetap aman).

## Tahap 3: Fitur Produktivitas

> **Konteks & aturan kerja:**
> - Tetap single-user lokal, Vanilla JS ES module, tanpa bundler; semua UI baru mengikuti pola modul yang ada (`dom.js`, `state.js`, `api.js`, `init*()` di `main.js`).
> - Semua fitur baru harus punya teks bahasa Indonesia yang konsisten, aksesibel (aria-label/fokus/Escape), dan berfungsi di tema terang/gelap serta mobile 320/390 tanpa overflow.
> - Setiap task backend wajib menambah/memperbarui test `node:test`; setiap task frontend wajib lolos `cd frontend && npm run check` dan dicek manual/Playwright.
> - Kerjakan **1 task per sesi**, jelaskan cara menguji, lalu tunggu konfirmasi.
> - **Keputusan yang sudah disepakati:** syntax highlight snippet memakai highlighter ringan sendiri di `frontend/js/highlight.js` (tanpa dependency, escape aman, bahasa umum + fallback teks polos).
> - **Urutan pengerjaan:** 3.1 → 3.2 → 3.3 → 3.4 → 3.5 → 3.6 → 3.7 → 3.8 → 3.9 → 3.10 → 3.11 → 3.12 → 3.13 → 3.14 → 3.15 → 3.16.

### 3A. Backend pendukung
- [x] **3.1 Catatan bookmark — migrasi, API & test**
  - **File:** `backend/migrations/003_catatan_bookmark.js` (baru), `backend/src/routes/items.js`, `backend/test/notes.test.js` (baru).
  - **Detail:** tambah kolom `notes TEXT NULL`; `POST /api/items` dan `PUT /api/items/:id` menerima `notes` opsional (string, trim, maks. 1000 karakter, string kosong/`null` → `NULL`; `PUT` tanpa `notes` mempertahankan nilai lama); field `notes` selalu ada di respons; validasi tipe salah/terlalu panjang → `400`.
  - **Uji:** `cd backend && npm test` (kasus POST isi/kosong, PUT ubah/pertahankan/kosongkan, batas 1000 karakter, tipe tidak valid).

- [x] **3.2 Endpoint PATCH parsial item**
  - **File:** `backend/src/routes/items.js`, `backend/test/patch-item.test.js` (baru).
  - **Detail:** tambah `PATCH /api/items/:id` untuk subset field `{ favorite, archived, language, notes }`; minimal satu field, field tak dikenal ditolak `400`, validasi tipe sama seperti POST/PUT, hanya kolom yang dikirim yang diubah; `404` untuk ID invalid/tidak ada; `updated_at` ikut terisi via trigger. Dipakai tombol cepat favorit/arsip di kartu.
  - **Uji:** `npm test` (patch satu/beberapa field, field kosong/tak dikenal `400`, `404`, nilai lama lain tidak berubah).

- [x] **3.3 Endpoint Export/Import backup JSON**
  - **File:** `backend/src/routes/backup.js` (baru), `backend/src/app.js`, `backend/test/backup.test.js` (baru).
  - **Detail:** mount `/api/backup`. `GET /api/backup/export` → `{ version: 1, exportedAt, items: [...] }` berisi semua item (termasuk arsip/sampah, kolom lengkap, urut `id ASC`). `POST /api/backup/import` menerima `{ mode: 'merge' | 'replace', items: [...] }`: validasi seluruh item lebih dulu (gagal → `400`, tidak ada perubahan), jalankan dalam transaksi; `replace` menghapus semua lalu insert, `merge` menambah semua item (tanpa dedupe); `id` diabaikan, `created_at`/`updated_at`/`deleted_at` dipertahankan bila valid; respons `{ mode, imported }`. Naikkan limit body JSON di `app.js` menjadi `2mb` agar backup besar tidak kena `413`.
  - **Uji:** `npm test` (export lengkap, replace, merge, payload invalid tidak mengubah DB, `mode` invalid `400`).

### 3B. Plumbing frontend
- [x] **3.4 Perluas wrapper API frontend & pakai `GET /api/tags`**
  - **File:** `frontend/js/api.js`, `frontend/js/items.js`, `frontend/js/tags.js`.
  - **Detail:** `fetchItems(filters, { signal })` menerima `search`, `type`, `tag`, `view` (dipetakan ke `favorite`/`archived`/`trashed`), `sort`, `limit`, `offset` dan mengembalikan `{ items, total }` (total dari header `X-Total-Count`, fallback `items.length`); update pemanggil di `items.js`. Tambah `patchItem`, `restoreItem`, `fetchTags`, `renameTag`, `removeTag`, `exportBackup`, `importBackup`; ubah `deleteItem(id, { permanent = false } = {})` untuk menambahkan `?permanent=true` saat perlu. `tags.js` ambil metadata dari `GET /api/tags` (konversi `{name,count}` → `{tag,count}`) alih-alih mengambil semua item.
  - **Uji:** `npm run check`, aplikasi lama tetap berjalan, popover tag & saran tag di form tetap muncul, `deleteItem(id)` lama tetap soft delete.

### 3C. Form, kartu & highlight
- [x] **3.5 Form: catatan untuk bookmark**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/item-form.js`, `frontend/style.css`.
  - **Detail:** tambah field `#field-notes` berisi `textarea#item-notes` (maks. 1000 karakter, petunjuk opsional) yang hanya tampil untuk tipe bookmark; isi dari `item.notes` saat edit; `resetFormState` mengosongkannya; masukkan `notes` ke `getFormSnapshot()` (dirty guard) dan payload simpan (`null` bila kosong untuk bookmark).
  - **Uji:** tambah/edit bookmark dengan catatan, catatan tampil lagi saat edit, toggle tipe mengosongkan/menyembunyikan dengan benar, dirty guard mendeteksi perubahan catatan.

- [x] **3.6 Form: bahasa untuk snippet**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/item-form.js`, `frontend/style.css`.
  - **Detail:** tambah field `#field-language` (`input#item-language` maks. 30 karakter + `datalist` saran: javascript, typescript, json, html, css, sql, python, bash) yang hanya tampil untuk snippet; isi dari `item.language` saat edit; masukkan ke snapshot dirty guard dan payload (`null` bila kosong; saat tipe bookmark dikirim `null` agar bahasa snippet lama tidak tertinggal).
  - **Uji:** tambah/edit snippet dengan/tanpa bahasa, nilai tersimpan dan tampil lagi saat edit, maks. 30 karakter, dirty guard mendeteksi perubahan bahasa.

- [x] **3.7 Kartu: tampilkan catatan bookmark & badge bahasa snippet**
  - **File:** `frontend/js/items.js`, `frontend/style.css`.
  - **Detail:** pada kartu bookmark, tampilkan paragraf `p.item-notes` (teks via `textContent`, `white-space: pre-wrap`) bila `item.notes` terisi. Pada meta kartu snippet, tampilkan badge `.item-language` bila `item.language` terisi.
  - **Uji:** catatan multi-baris tampil aman (termasuk input berisi HTML), badge bahasa tampil di terang/gelap, kartu tanpa nilai tidak menambah elemen kosong.

- [x] **3.8 Syntax highlight snippet**
  - **File:** `frontend/js/highlight.js` (baru), `frontend/js/items.js`, `frontend/style.css`.
  - **Detail:** buat highlighter ringan tanpa dependency untuk bahasa umum (`js`, `ts`, `json`, `html`, `css`, `sql`, `python`, `bash`) yang meng-escape teks (tanpa `innerHTML` dari data mentah) dan membungkus token dengan `<span class="tok-...">`; fallback teks polos untuk bahasa kosong/tidak dikenal. `createSnippetContent(content, language)` memakai hasil highlight untuk tampilan, tetapi tombol Copy tetap menyalin `content` mentah. Fitur collapse/expand tetap bekerja. Tambah token warna terang/gelap di CSS.
  - **Uji:** snippet tiap bahasa ter-highlight, kode berisi `<script>alert(1)</script>` tampil sebagai teks, copy tetap persis sama, bahasa tidak dikenal tetap terbaca.

### 3D. Tampilan, aksi item, sort & paginasi
- [x] **3.9 Toolbar tampilan daftar: Aktif / Favorit / Arsip / Sampah**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/state.js`, `frontend/js/filters.js`, `frontend/js/api.js`, `frontend/js/items.js`, `frontend/style.css`.
  - **Detail:** tambah segmented `view-filter` (nilai `active`, `favorites`, `archived`, `trash`) di area toolbar/daftar; simpan di `state.filters.view` dan URL `?view=` (default `active`, tidak ditulis ke URL); `syncUrl`/`readFiltersFromUrl`/`resetFilters` menanganinya; `api.js` memetakan view ke query yang ada; `renderEmptyState` menampilkan pesan/ikon berbeda per view (mis. "Belum ada item favorit", "Arsip masih kosong", "Sampah kosong") dan tidak menampilkan "Tambah item pertama" di view arsip/sampah.
  - **Uji:** pindah tab mengubah query API, deep link `?view=archived`/`?view=trash` bekerja, back/forward browser benar, reset mengembalikan ke view aktif, state kosong tiap view sesuai.

- [x] **3.10 Aksi cepat kartu: favorit & arsip**
  - **File:** `frontend/index.html`, `frontend/js/items.js`, `frontend/style.css`.
  - **Detail:** tambah symbol `icon-star` dan `icon-archive` di sprite. Di kartu view aktif/favorit/arsip tampilkan tombol ikon bintang (`aria-pressed`, label "Tandai favorit"/"Hapus dari favorit") dan tombol arsip ("Arsipkan"); di view arsip tombol arsip berubah menjadi "Kembalikan dari arsip" (pakai `patchItem`). Saat sukses: toast, `fetchItems()` ulang, `refreshTagMeta()` (impor dari `tags.js`), fokus kembali ke heading bila kartu hilang dari daftar; saat gagal: toast error dan status tombol kembali. Tombol dinonaktifkan selama request.
  - **Uji:** favorit/unfavorite bertahan setelah reload, arsip hilang dari view aktif dan muncul di view arsip + bisa dikembalikan, error jaringan menampilkan toast tanpa merusak daftar.

- [x] **3.11 Sampah: pulihkan, hapus permanen & perbarui dialog hapus**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/state.js`, `frontend/js/items.js`, `frontend/js/delete-dialog.js`, `frontend/style.css`.
  - **Detail:** di view sampah kartu hanya menampilkan aksi "Pulihkan" (panggil `restoreItem`, toast "Item dipulihkan dari sampah.", refresh daftar & tag) dan "Hapus permanen" (buka dialog hapus mode permanen → `deleteItem(id, { permanent: true })`), tanpa Edit/Favorit/Arsip. Dialog hapus punya dua mode: hapus biasa → judul "Pindahkan ke sampah?", pesan item akan dipindahkan, hint "Item masih bisa dipulihkan dari Sampah.", label tombol "Pindahkan ke sampah", sukses toast "Item dipindahkan ke sampah."; permanen → teks "akan dihapus permanen", hint "Tindakan ini tidak dapat dibatalkan.", label "Hapus permanen", toast "Item dihapus permanen.". Error inline/retry/Escape/Batal tetap seperti sebelumnya.
  - **Uji:** hapus item dari daftar aktif muncul di sampah, pulihkan kembali ke aktif, hapus permanen hilang total, teks dialog & toast sesuai mode, Escape/Batal/error/retry tetap lulus.

- [x] **3.12 Sortir daftar**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/state.js`, `frontend/js/filters.js`, `frontend/js/api.js`, `frontend/style.css`.
  - **Detail:** tambah `select#sort-filter` di toolbar dengan opsi `newest` (Terbaru), `oldest` (Terlama), `title` (Judul A–Z), `updated` (Terakhir diperbarui); simpan di `state.filters.sort` dan URL `?sort=` (default `newest`); `api.fetchItems` mengirim `sort`; `resetFilters` mengembalikan ke `newest`; label aksesibel untuk select.
  - **Uji:** tiap opsi mengubah urutan dari API, deep link `?sort=title` bekerja, reset mereset sort, tetap sinkron saat filter lain berubah.

- [x] **3.13 Paginasi "Muat lebih banyak"**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/state.js`, `frontend/js/api.js`, `frontend/js/items.js`, `frontend/js/filters.js`, `frontend/style.css`.
  - **Detail:** tambah kontainer + tombol `#load-more` setelah `#items-list`; batas awal 20 item (`limit=20`, `offset` bertambah); `fetchItems({ append = false })`: mode awal mengganti daftar, mode append menambah kartu tanpa menghapus daftar lama dan menampilkan status loading tombol ("Memuat…"); status daftar menjadi "Menampilkan X dari Y item" memakai `total` dari header `X-Total-Count`; tombol tampil hanya jika `items.length < total`; error append ditampilkan inline/toast tanpa menghilangkan item yang sudah tampil; perubahan filter/view/sort selalu reset ke halaman pertama; daftar kosong tetap memakai state block yang ada.
  - **Uji:** dengan >20 item, klik Muat lebih banyak menambah item dan tombol hilang saat habis, status jumlah benar, ganti filter mereset paginasi, error saat load more tidak menghapus daftar.

### 3E. Manajemen tag & backup
- [x] **3.14 Dialog manajemen tag (rename/merge & hapus)**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/tag-manager.js` (baru), `frontend/js/filters.js`, `frontend/js/tags.js`, `frontend/js/main.js`, `frontend/style.css`.
  - **Detail:** tambah tombol "Kelola tag" di footer popover tag yang membuka dialog `#tag-manager-dialog`; daftar tag diambil dari `state.tagCounts` (sumber `/api/tags`) dengan jumlah item; tiap baris punya aksi rename (input inline + simpan/batal, nama baru sama dengan tag lain = merge, validasi kosong/koma, error inline) dan hapus (konfirmasi inline di baris, bukan `window.confirm`); panggil `renameTag`/`removeTag`, tampilkan busy state, toast sukses/gagal, `refreshTagMeta()`, `fetchItems()`, dan sesuaikan `state.filters.tag` bila tag aktif di-rename/dihapus; dialog aksesibel (focus trap, Escape, klik backdrop, fokus kembali ke tombol pembuka).
  - **Uji:** rename tag memperbarui semua kartu & chip filter, rename ke nama tag yang ada menggabungkan tanpa duplikat, hapus tag melepas dari kartu, error inline saat gagal, keyboard/Escape/backdrop bekerja, mobile 320 tanpa overflow.

- [x] **3.15 UI Export/Import JSON**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/backup.js` (baru), `frontend/js/main.js`, `frontend/style.css`.
  - **Detail:** tambah tombol "Ekspor" dan "Impor" di header (label jelas/aria-label, ikon baru di sprite); Ekspor memanggil `exportBackup()`, unduh file `vault-backup-YYYYMMDD.json` via Blob + `<a download>`, toast sukses. Impor membuka dialog `#import-dialog` dengan file input JSON, pilihan mode `merge`/`replace` (default `merge`, ada peringatan bahwa `replace` menghapus semua data lama), tampilkan error inline untuk file bukan JSON/format salah/error server, nonaktifkan tombol saat proses, setelah sukses toast jumlah item dan refresh daftar + metadata tag + fokus heading; dialog mendukung Escape/backdrop/focus trap dan reset saat ditutup.
  - **Uji:** hasil ekspor bisa diimpor ulang (mode replace memulihkan data), mode merge menambah item, file invalid menampilkan error tanpa mengubah data, tombol/escape/fokus benar, mobile 320 tanpa overflow.

### 3F. QA & dokumentasi
- [x] **3.16 QA menyeluruh & dokumentasi Tahap 3**
  - **File:** `SPEC.md`, `README.md`, `TASK.md`, `QA-REPORT-V2.md` (baru).
  - **Detail:** perbarui `SPEC.md` (kolom `notes`, endpoint `PATCH /api/items/:id`, endpoint `/api/backup/*`, perilaku soft delete vs hapus permanen, fitur frontend baru); `README.md` (cara backup/import, ringkasan fitur); centang task Tahap 3 di `TASK.md` setelah lulus; tulis laporan QA (`QA-REPORT-V2.md`) berisi hasil skenario Playwright/manual: favorit, arsip, sampah/restore/permanent, sort, pagination, catatan & bahasa, highlight, manajemen tag, export/import, tema terang/gelap, mobile 390/320, regresi alur v1, 0 error JavaScript, `npm test` dan `npm run check` lulus.
  - **Uji:** seluruh test backend lulus, `frontend npm run check` lulus, live smoke test via Express tanpa error console.

## Tahap 4: PWA, Bookmarklet, Shortcut, Pencarian Penuh & QA

> **Konteks & aturan kerja:**
> - Tetap single-user lokal, Vanilla JS ES module, tanpa bundler; `style.css` tetap satu file.
> - Semua UI baru harus aksesibel, berbahasa Indonesia, berfungsi di tema terang/gelap dan mobile 320/390 tanpa overflow.
> - Setiap task backend wajib menambah/memperbarui test `node:test`; setiap task frontend wajib lolos `cd frontend && npm run check` dan diuji manual/Playwright.
> - Kerjakan **1 task per sesi**, jelaskan cara menguji, lalu tunggu konfirmasi.
> - **Keputusan yang sudah disepakati:**
>   - Full-text search disertakan: PostgreSQL `tsvector` + index GIN, pencarian multi-kata/frasa, tetap mendukung substring lama lewat fallback `ILIKE`.
>   - Bookmarklet membuka tab Vault lalu dialog Tambah item sudah terisi URL dan judul halaman.
>   - PWA hanya meng-cache shell aplikasi; `/api/*` tetap network-only dan tidak pernah di-cache, jadi tidak ada data basi dan tidak ada penulisan offline.
> - **Urutan pengerjaan:** 4.1 → 4.2 → 4.3 → 4.4 → 4.5 → 4.6 → 4.7.

### 4A. Pencarian penuh
- [x] **4.1 Pencarian penuh PostgreSQL — migrasi, API & test**
  - **File:** `backend/migrations/004_pencarian_penuh.js` (baru), `backend/src/routes/items.js`, `backend/test/search.test.js` (baru).
  - **Detail:** tambah kolom `search_vector tsvector` + trigger `BEFORE INSERT OR UPDATE OF title, content, tags` yang mengisi `to_tsvector('simple', title || content || tags)` (pakai trigger, bukan generated column, agar `array_to_string(tags)` tidak bermasalah dengan aturan IMMUTABLE), backfill baris lama, dan index GIN. Ubah klausa `search` di `GET /api/items` menjadi `search_vector @@ websearch_to_tsquery('simple', $n)` **OR** `ILIKE` lama pada judul/isi/tag, tetap digabung dengan filter view/tipe/tag/sort/paginasi dan `X-Total-Count`. Query kosong tetap diabaikan; input aneh (`"`, `-`, `:`, `'`) tidak boleh membuat error 500.
  - **Uji:** `cd backend && npm test` — multi-kata lintas judul/isi/tag, frasa dalam tanda kutip, substring/parsial lama tetap cocok, karakter khusus aman, update item memperbarui hasil pencarian, kombinasi dengan filter dan paginasi.

### 4B. PWA
- [x] **4.2 Manifest, ikon & metadata installable**
  - **File:** `frontend/manifest.webmanifest` (baru), `frontend/icons/icon.svg`, `frontend/icons/icon-192.png`, `frontend/icons/icon-512.png`, `frontend/icons/icon-maskable-512.png` (baru), `frontend/index.html`, `backend/src/app.js`, `backend/test/static-pwa.test.js` (baru).
  - **Detail:** manifest berisi `name`, `short_name`, `description`, `lang: "id"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `background_color`, `theme_color`, ikon 192/512 (`purpose: "any"`) dan 512 (`purpose: "maskable"`). Tambah `<link rel="manifest">`, favicon, dan `apple-touch-icon` di `index.html`. Di `app.js`, pastikan `.webmanifest` disajikan dengan `Content-Type: application/manifest+json` (via `setHeaders` static) tanpa mengganggu route `/api/*`.
  - **Uji:** `npm test` di backend (manifest 200 + content-type benar, semua ikon 200), cek panel Application browser bahwa manifest terbaca dan ikon termuat, `cd frontend && npm run check`, tampilan mobile tidak berubah.

- [x] **4.3 Service worker: offline shell, banner offline & pembaruan**
  - **File:** `frontend/sw.js` (baru), `frontend/js/pwa.js` (baru), `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/main.js`, `frontend/style.css`, `frontend/package.json`, `backend/src/app.js`, `backend/test/static-pwa.test.js` (update).
  - **Detail:** daftarkan `/sw.js` hanya jika browser mendukung dan secure context. `sw.js` meng-cache daftar eksplisit shell (`/`, `/index.html`, `/style.css`, `/manifest.webmanifest`, ikon, dan seluruh modul `js/*.js` termasuk `pwa.js`); navigasi network-first dengan fallback `/index.html`; aset statis same-origin cache-first; `/api/*` dan request cross-origin **tidak di-intercept/di-cache**. Aktifkan pembersihan cache lama, `skipWaiting` hanya lewat pesan dari halaman, dan `clients.claim`. Tambah banner offline (`#offline-banner`, muncul saat `offline`/`navigator.onLine === false`, hilang saat `online`) dan banner versi baru (`#update-banner` + tombol `#update-reload` yang mengirim `SKIP_WAITING` lalu reload sekali saat `controllerchange`). Di `package.json`, ubah script check menjadi `node --check sw.js js/*.js`. Di `app.js`, `/sw.js` disajikan dengan `Cache-Control: no-cache`. Di test static, tambahkan pengecekan `/sw.js` 200 + header tersebut.
  - **Uji:** `npm test` backend, `npm run check`, muat online → aktifkan offline di Playwright/DevTools → reload tetap menampilkan shell dan banner offline, request API gagal dengan state error/retry yang ada (tidak menampilkan data dari cache), online kembali normal; simulasi versi SW baru memunculkan banner pembaruan dan tombol reload bekerja; tidak ada error console.

- [x] **4.4 Tombol "Pasang aplikasi"**
  - **File:** `frontend/js/pwa.js`, `frontend/js/dom.js`, `frontend/index.html`, `frontend/style.css`.
  - **Detail:** tangkap event `beforeinstallprompt` (`preventDefault`), tampilkan tombol `#install-app` di header yang tersembunyi secara default. Klik tombol memanggil `prompt()`, lalu sembunyikan tombol setelah pilihan pengguna; event `appinstalled` menyembunyikan tombol dan menampilkan toast "Aplikasi berhasil dipasang.". Tambah ikon baru di sprite bila perlu; jangan menampilkan tombol jika browser tidak mendukung atau aplikasi sudah berjalan dalam mode standalone.
  - **Uji:** `npm run check`; di Chromium yang memenuhi syarat install tombol muncul dan membuka prompt, di browser tidak mendukung tombol tetap tersembunyi, setelah dipasang tombol hilang, header tetap rapi di 390/320 tanpa overflow.

### 4C. Bookmarklet & shortcut keyboard
- [x] **4.5 Bookmarklet & prefill form tambah**
  - **File:** `frontend/js/bookmarklet.js` (baru), `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/item-form.js`, `frontend/js/main.js`, `frontend/sw.js`, `frontend/style.css`.
  - **Detail:** tambah tombol header `#open-bookmarklet` dan dialog `#bookmarklet-dialog` berisi tautan yang bisa di-drag (`javascript:...`), kode bookmarklet, tombol salin, dan petunjuk singkat. Kode dibuat dari `window.location.origin` saat ini: mengambil `location.href` + `document.title`, lalu membuka `${origin}/?add=1&url=…&title=…` di tab baru. Saat aplikasi dimuat, `consumePendingAddFromUrl()` membaca parameter tersebut **sebelum** `applyFiltersFromUrl()`: validasi URL hanya `http`/`https` (pakai `getSafeHttpUrl`), judul di-trim maks. 150 karakter, hapus parameter `add`/`url`/`title` dengan `history.replaceState` sambil mempertahankan parameter filter lain dan hash, lalu buka dialog tambah dengan tipe bookmark, URL, dan judul terisi. Judul dari bookmarklet dianggap manual (`state.titleManual = true`) agar autofill tidak menimpanya; snapshot dirty guard diambil setelah prefill. `openAddDialog` menerima opsi prefill; semua nilai diisi lewat `.value`, bukan HTML. Tambahkan `/js/bookmarklet.js` ke precache `sw.js` dan naikkan versi cache.
  - **Uji:** `npm run check`; buka dialog, salin/drag bookmarklet, klik dari halaman lain → tab Vault terbuka dan dialog tambah terisi; judul tidak ditimpa autofill; simpan berhasil; refresh tidak membuka dialog lagi; parameter URL tidak valid diabaikan dengan aman; tombol salin, Escape/backdrop/focus trap, dan mobile 320 tanpa overflow.

- [x] **4.6 Shortcut keyboard & dialog bantuan**
  - **File:** `frontend/js/shortcuts.js` (baru), `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/filters.js`, `frontend/js/main.js`, `frontend/sw.js`, `frontend/style.css`.
  - **Detail:** shortcut saat fokus tidak berada di input/textarea/select/contenteditable, tidak ada `<dialog open>`, tanpa modifier Ctrl/Meta/Alt, dan bukan key repeat/IME: `/` fokus ke pencarian, `n` buka tambah item, `1`/`2`/`3`/`4` pindah ke tampilan Aktif/Favorit/Arsip/Sampah, `b` buka dialog bookmarklet, `?` buka dialog bantuan. Tambah fungsi ekspor `setView(view)` di `filters.js` (set state, sinkron kontrol, `applyFiltersNow` sehingga URL dan paginasi ikut reset). Tambah tombol `#shortcuts-open` di toolbar dan dialog `#shortcuts-dialog` berisi daftar shortcut dengan `<kbd>`, memakai focus trap/backdrop/Escape yang sama dan mengembalikan fokus ke pembuka. Tambahkan `/js/shortcuts.js` ke precache `sw.js` dan naikkan versi cache.
  - **Uji:** `npm run check`; tiap shortcut bekerja dari halaman utama; mengetik `/`, `n`, `1`, `?` di kolom input tidak memicu shortcut; shortcut tidak aktif saat dialog terbuka; tombol bantuan bisa dipakai tanpa keyboard dan di mobile; Escape/backdrop mengembalikan fokus; pindah view lewat angka memperbarui URL dan mereset paginasi.

### 4D. QA & dokumentasi
- [x] **4.7 QA menyeluruh & dokumentasi Tahap 4**
  - **File:** `SPEC.md`, `README.md`, `TASK.md`, `QA-REPORT-V3.md` (baru).
  - **Detail:** perbarui `SPEC.md` (trigger/kolom `search_vector`, index GIN, semantik `search` FTS + fallback `ILIKE`; manifest, service worker, cakupan cache offline & API network-only, perilaku banner offline/pembaruan; bookmarklet, parameter `add/url/title` dan pembersihannya; daftar shortcut; batasan offline). Perbarui `README.md` (cara pasang PWA, menambah bookmarklet, tabel shortcut, pencarian multi-kata, catatan bahwa data tetap butuh koneksi). Centang task Tahap 4 di `TASK.md`. Tulis `QA-REPORT-V3.md` berisi hasil Playwright/manual: pencarian penuh, manifest/install, offline shell + API error, banner pembaruan, tombol pasang, bookmarklet dari halaman eksternal + prefill + dirty guard, semua shortcut, tema terang/gelap, mobile 390/320, regresi alur v1–v3, 0 error JavaScript, `npm test` dan `npm run check` lulus. Jangan menimpa `QA-REPORT-V2.md`.
  - **Uji:** seluruh test backend lulus, `cd frontend && npm run check` lulus, live smoke test via Express, dan verifikasi manual/Playwright sesuai daftar di laporan.

> **Catatan penting:** setiap kali ada modul JS baru setelah **4.3** (`bookmarklet.js` dan `shortcuts.js`), daftar precache dan versi cache di `frontend/sw.js` **wajib ikut diperbarui** agar mode offline tidak kehilangan modul baru.

## Tahap 5: UI/UX V2 — Arsip Editorial

> **Konteks & aturan kerja:**
> - Tidak ada perubahan API, database, atau dependency baru. Fokus di frontend; backend hanya test static untuk font.
> - Semua ID elemen yang dipakai JavaScript dipertahankan atau dipetakan ulang di `dom.js`; perilaku v1–v4 tidak boleh berubah.
> - `style.css` tetap satu file; font disimpan lokal; tetap Vanilla JS ES module.
> - Semua task wajib lolos `cd frontend && npm run check`, dicek di tema terang/gelap dan mobile 390/320, tanpa error console.
> - Kerjakan 1 task per sesi, lalu tunggu konfirmasi.
> - **Keputusan yang sudah disepakati:**
>   - Arah visual: **Arsip Editorial** — kanvas kertas hangat, tinta gelap, aksen biru tinta yang hemat, pemisah halus, tanpa shadow tebal dan tanpa pill di semua tempat.
>   - Tipografi: **Instrument Sans** untuk UI/body, **Instrument Serif** untuk brand & heading, **JetBrains Mono** untuk URL/kode.
>   - Font di-self-host sebagai WOFF2 di `frontend/fonts/`, tanpa request ke Google Fonts, dan ikut di-precache service worker.
>   - Layout desktop: **sidebar filter + area daftar**. Tampilan **Aktif/Favorit/Arsip/Sampah** menjadi navigasi vertikal di bagian atas sidebar (ikon + label, item aktif dengan latar lembut + indikator kiri), **bukan segmented control** dan tidak lagi berada di bawah pencarian.
>   - Mobile **first-class sejak awal**, bukan turunan layout desktop: header memakai menu utilitas yang menjadi bottom sheet; pencarian berada di atas; **segmented bar tampilan dihapus**. Tampilan dipindah ke **bottom nav ≤600px dengan 5 slot: Aktif · Favorit · Tambah (tengah) · Arsip · Sampah**. Tombol Tambah di header disembunyikan di ≤600px; tombol tengah memanggil `openAddDialog` yang sama. Tipe/Tag/Urutkan dibuka lewat tombol **Filter** dalam bottom sheet.
>   - Kartu item mobile: aksi utama + ikon favorit/arsip inline, sedangkan Edit/Hapus/aksi sekunder lain masuk menu tiga titik (atau bottom sheet) di kartu.
>   - Motion: halus dan tenang untuk orientasi (bukan dekorasi), tanpa stagger/bounce/animasi tema, hanya `transform`/`opacity`, dan selalu menghormati `prefers-reduced-motion`.
> - **Urutan:** 5.1 → 5.2 → 5.3 → 5.4 → 5.5 → 5.6 → 5.7 → 5.8 → 5.9 → 5.10 → 5.11 → 5.12.

### 5A. Fondasi visual
- [x] **5.1 Tipografi self-host & skala teks**
  - **File:** `frontend/fonts/instrument-sans-variable.woff2`, `frontend/fonts/instrument-serif-regular.woff2`, `frontend/fonts/instrument-serif-italic.woff2`, `frontend/fonts/jetbrains-mono-variable.woff2`, `frontend/fonts/OFL.txt` (semua baru), `frontend/index.html`, `frontend/style.css`, `frontend/sw.js`, `backend/test/static-pwa.test.js`.
  - **Detail:** tambahkan `@font-face` dengan subset latin dan `font-display: swap`, fallback stack yang aman, preload hanya font kritis (Instrument Sans dan Instrument Serif regular). Terapkan skala: base 15px/1.6, teks sekunder 14px, meta 12.5–13px, label form 13px, judul item 18px/1.35 sans 600, heading section 26–28px serif, kode 13.5px/1.65 JetBrains Mono. Gunakan `tabular-nums` untuk tanggal/jumlah dan batasi bobot 400/500/600. Masukkan keempat font ke precache `sw.js` dan naikkan versi cache. Test static memastikan semua font 200 dan bertipe `font/woff2`.
  - **Uji:** `cd backend && npm test`, `cd frontend && npm run check`, cek `document.fonts` memuat ketiga keluarga, tidak ada request eksternal, offline tetap memakai font yang sama.

- [x] **5.2 Palet editorial & token komponen**
  - **File:** `frontend/style.css`, `frontend/index.html`, `frontend/js/theme.js`, `frontend/manifest.webmanifest`.
  - **Detail:** ganti token warna menjadi palet kertas hangat: light `#f4efe6` canvas, `#fbf8f2` surface, tinta `#201d18`, muted `#625b50`, border `#ded5c6`, aksen biru tinta `#234e70`; dark memakai charcoal hangat `#151412` / `#1d1b18` dengan teks `#ede7db` dan aksen `#9cbfd8`. Sesuaikan warna danger/success/warning dan token syntax highlight agar menyatu. Kurangi shadow menjadi nyaris rata, definisikan radius kecil (4/8/12), skala spacing, focus ring, dan alias token lama bila perlu. Samakan `theme-color` di inline script, `theme.js`, dan manifest dengan warna baru.
  - **Uji:** `npm run check`, cek kontras teks utama/muted/tombol di light dan dark, tidak ada flash warna lama saat reload, warna browser chrome mobile mengikuti tema.

### 5B. Struktur & navigasi
- [x] **5.3 Shell aplikasi: header ringkas, menu utilitas, sidebar filter**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/header-menu.js` (baru), `frontend/js/main.js`, `frontend/js/filters.js`, `frontend/sw.js`, `frontend/style.css`.
  - **Detail:** header hanya berisi brand, pemilih tema, tombol primer **Tambah item**, dan tombol **Lainnya** yang membuka menu utilitas berisi Pasang aplikasi (tetap `hidden` sampai event install), Bookmarklet, Ekspor, Impor, dan Pintasan keyboard — semua ID lama dipertahankan. Menu mendukung `aria-expanded`, tutup dengan Escape/klik luar, dan mengembalikan fokus. Di desktop, ubah layout menjadi grid sidebar kiri (Tampilan, Tipe, Tag, Urutkan) + area utama (pencarian, filter aktif, daftar); sidebar sticky di bawah header. Pindahkan pencarian ke area utama di atas grid. Di mobile, sidebar runtuh menjadi tab tampilan + baris filter ringkas terlebih dahulu (pola bottom sheet filter dan menu aksi kartu dilanjutkan di task 5.5; pola bottom nav, penyembunyian tombol Tambah header, dan navigasi vertikal sidebar desktop dituntaskan di task 5.7); menu **Lainnya** berbentuk bottom sheet dengan `100dvh`, scroll internal, dan padding `env(safe-area-inset-bottom)`. Header memakai target 44px, padding `env(safe-area-inset-top)`, dan label Tambah disembunyikan di layar sangat sempit dengan `aria-label` tetap ada. Perbarui heading daftar sesuai view aktif melalui `filters.js` (`syncViewHeading()`), tanpa mengubah state/filter. Tambahkan `/js/header-menu.js` ke precache `sw.js`.
  - **Uji:** semua filter, deep link, reset, paginasi, tag popover, shortcut angka, tombol install/backup/bookmarklet tetap berfungsi; menu bisa ditutup keyboard/klik luar; 320/390 tanpa overflow; sidebar tidak menutupi konten saat di-scroll.

### 5C. Konten utama
- [x] **5.4 Daftar item editorial**
  - **File:** `frontend/js/items.js`, `frontend/style.css`.
  - **Detail:** ubah kartu item menjadi baris editorial: tanpa radius/shadow, pemisah garis tipis atas-bawah, hover berupa perubahan latar sangat halus, padding lebih lega. Badge `BOOKMARK`/`SNIPPET` uppercase diganti meta tenang (ikon + label kecil), platform/bahasa menjadi teks inline, tanggal memakai `tabular-nums`. Judul item lebih dominan. URL menjadi tautan monospace tanpa kotak; catatan memakai aturan kiri tipis; blok kode memakai permukaan kontras dengan token baru; preview video tetap 16:9 maks. 440px dengan border tipis. Tag menjadi tautan `#tag` tanpa pill. Kelompokkan aksi: aksi utama (Buka link/Copy) menonjol, favorit/arsip sebagai ikon berlabel aksesibel, Edit dan Hapus lebih tenang; di mobile susun agar Hapus tidak terlempar sendirian. Perbarui skeleton, empty state, dan error state mengikuti bahasa visual yang sama.
  - **Uji:** `npm run check`, semua aksi kartu (copy, buka link, favorit, arsip, restore, hapus permanen, edit) tetap bekerja, catatan multi-baris aman, preview tetap 16:9, tidak ada overflow di 320/390, state kosong tiap view tetap jelas.

- [x] **5.5 Pola mobile: bottom sheet filter & menu aksi kartu**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/filters.js`, `frontend/js/filter-sheet.js` (baru), `frontend/js/items.js`, `frontend/js/main.js`, `frontend/sw.js`, `frontend/style.css`.
  - **Detail:** tambah tombol **Filter** di mobile dengan indikator jumlah filter aktif dan dialog bottom sheet `#filter-sheet` berisi Tipe, Tag (daftar + jumlah), dan Urutkan; sinkronkan dengan kontrol sidebar desktop lewat helper di `filters.js` (jangan menduplikasi state); tombol Reset dan Selesai; perubahan filter langsung diterapkan tanpa menutup paksa sheet. Pada kartu mobile, tampilkan aksi utama + ikon favorit/arsip + tombol tiga titik; tombol tersebut membuka menu aksi berisi Edit, Hapus, atau Pulihkan/Hapus permanen sesuai view. Menu aksesibel: Escape, klik luar, fokus kembali, dan aksi destruktif tetap memakai dialog konfirmasi lama. Bottom sheet memakai `100dvh`, padding `env(safe-area-inset-bottom)`, scroll internal, dan input 16px agar tidak memicu zoom iOS. Tambahkan `/js/filter-sheet.js` ke precache `sw.js` dan naikkan versi cache.
  - **Uji:** `npm run check`; filter dari sheet mengubah query API, URL, chip aktif, dan kontrol desktop; reset mengembalikan filter; menu kartu menampilkan aksi sesuai view; keyboard/Escape/backdrop lulus; 320/390 tanpa overflow; keyboard virtual tidak menutupi input.

- [x] **5.6 Modal & dialog: bahasa visual editorial**
  - **File:** `frontend/index.html`, `frontend/style.css`.
  - **Detail:** terapkan permukaan kertas, garis tipis, heading serif, dan spacing baru pada modal tambah/edit, dialog hapus, kelola tag, impor, bookmarklet, pintasan keyboard, serta `#discard-prompt`. Perbesar keterbacaan input (44px di desktop, 16px di mobile), rapikan jarak label-hint-error, buat footer aksi lebih tenang, dan pertahankan mobile bottom sheet dengan `max-height: 92dvh`, scroll internal, padding `env(safe-area-inset-bottom)`, serta perilaku aman saat keyboard virtual muncul. Bedakan modal konfirmasi destruktif dengan aksen danger yang terukur, bukan blok merah besar. Jangan mengubah ID atau alur fokus.
  - **Uji:** buka semua dialog di light/dark desktop dan mobile; focus trap, Escape, backdrop, tombol simpan/batal, error inline, dan dirty guard tetap lulus; tidak ada dialog yang melebar dari viewport 320.

- [x] **5.7 Navigasi tampilan: sidebar vertikal desktop & bottom nav mobile**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/item-form.js`, `frontend/sw.js`, `frontend/style.css`.
  - **Detail:** hapus tampilan segmented `view-filter` dari area konten. Di desktop, jadikan `#view-filter` navigasi vertikal di bagian atas sidebar: setiap tampilan berupa baris ikon (bookmark/star/archive/trash) + label, item aktif memakai latar biru tinta lembut + indikator garis kiri, dipisahkan dari kelompok Filter dengan hairline. Di mobile ≤600px, pindahkan radio group yang sama (`#view-filter`) menjadi bottom nav fixed dengan 5 slot berurutan **Aktif · Favorit · Tambah · Arsip · Sampah**; tombol Tambah tengah (`#open-add-mobile`) adalah tombol aksi terpisah yang memanggil `openAddDialog` yang sama dan disembunyikan di desktop, sedangkan `#open-add-item` di header disembunyikan di ≤600px agar tidak duplikat. Bottom nav memakai background kertas, hairline atas, indikator aktif tipis, target sentuh ≥48px, `env(safe-area-inset-bottom)`, dan konten utama mendapat padding bawah agar item terakhir tidak tertutup; bottom nav tersembunyi di >600px. Fokus utama tetap heading daftar; shortcut angka `1`–`4` tetap bekerja karena state radio group tidak berubah. Naikkan versi cache `sw.js` karena HTML/CSS berubah.
  - **Uji:** `npm run check`; desktop menampilkan navigasi vertikal di sidebar (bukan segmented di konten), mobile ≤600px menampilkan bottom nav 5 slot dengan tombol Tambah tengah yang membuka dialog tambah; tombol Tambah header tidak terlihat ganda di mobile; pindah tampilan via nav, shortcut angka, deep link `?view=`, dan back/forward tetap sinkron; item terakhir tidak tertutup bottom nav di 320/390; 601px ke atas kembali ke sidebar tanpa bottom nav; tidak ada error console.

- [x] **5.8 Form usability: penghitung karakter & bantuan field**
  - **File:** `frontend/index.html`, `frontend/js/dom.js`, `frontend/js/item-form.js`, `frontend/style.css`.
  - **Detail:** tambahkan penghitung karakter live untuk Judul (150), Catatan (1000), dan Bahasa (30) dengan `aria-live` yang tidak mengganggu saat mengetik (mis. update teks biasa). Tampilkan penanda “Opsional” secara konsisten, petunjuk singkat pada field yang membingungkan, dan pastikan pesan error tetap terbaca. Fokus otomatis ke field tidak valid pertama tetap berjalan.
  - **Uji:** `npm run check`; counter berubah saat mengetik, tetap benar saat edit dan reset, tidak menghitung spasi berlebih secara menyesatkan, error validasi tetap muncul, tidak memperlambat input.

### 5D. Komponen, responsif & QA
- [x] **5.9 Popover, toast, banner, chip & state blocks**
  - **File:** `frontend/style.css`, `frontend/index.html`.
  - **Detail:** samakan bahasa visual untuk theme menu, tag popover, menu utilitas, toast, banner offline/update, filter chip, tag suggestion, dan state kosong/loading/error. Kurangi shadow dan border tebal, gunakan surface kertas + hairline, pastikan hierarki tombol di dalamnya jelas, dan jaga target sentuh minimal 44px di perangkat kasar. Empty state memakai heading serif ringan + satu aksi jelas.
  - **Uji:** `npm run check`, popover tetap dapat dibuka/ditutup keyboard, toast terbaca di light/dark, tag popover tidak terpotong di mobile, banner offline/update tetap terlihat dan tidak menutupi konten.

- [x] **5.10 Sistem motion & micro-interaction**
  - **File:** `frontend/style.css`, `frontend/sw.js`.
  - **Detail:** tambah token durasi/easing (`fast` 110ms untuk hover/focus/ikon, `base` 170ms untuk menu/popover/indikator, `slow` 240ms untuk dialog/bottom sheet) dengan easing `cubic-bezier(0.22, 1, 0.36, 1)` tanpa overshoot. Satukan keyframes yang tersebar dan terapkan: menu/popover fade + geser vertikal 4px; dialog desktop fade/scale 0.985 + geser 4px; bottom sheet dan filter sheet backdrop fade + panel naik 16–20px; bottom nav indikator aktif 140ms dan tombol Tambah tengah feedback tekan `scale(0.97)` ±90ms; toast fade + geser 8px; tombol Copy crossfade teks/ikon ke centang; hover/focus hanya warna/background/border/fill ikon tanpa lift/shadow. Skeleton hanya tampil jika loading lambat (>150ms) dengan shimmer sangat lembut. Jangan animasikan daftar dengan stagger, jangan animasi warna massal saat ganti tema, jangan animasi tinggi baris saat item dihapus. Hanya animasikan `transform`/`opacity`; `prefers-reduced-motion: reduce` mematikan transform/geser/shimmer dan menyisakan perubahan instan atau opacity singkat. Naikkan versi cache `sw.js` karena `style.css` berubah.
  - **Uji:** `npm run check`; cek menu, dialog, bottom sheet, filter sheet, toast, bottom nav, dan tombol Copy di light/dark desktop+mobile; tidak ada jank atau layout shift; `prefers-reduced-motion` dimatikan di DevTools/Playwright dan animasi transform/shimmer hilang; ganti tema tetap instan; tidak ada error console.

- [x] **5.11 Aksesibilitas, fokus & poles mobile**
  - **File:** `frontend/index.html`, `frontend/style.css`, `frontend/js/items.js`.
  - **Detail:** tambahkan skip link ke konten utama, pastikan urutan fokus logis setelah perubahan layout, dan focus ring konsisten di semua permukaan. Verifikasi implementasi `prefers-reduced-motion` dari task 5.10 tetap bekerja di seluruh komponen. Audit ulang breakpoint 760/600/420/380/340 untuk sidebar, bottom nav, header, aksi kartu, dan modal; pastikan perpindahan antara navigasi vertikal sidebar (>600px) dan bottom nav (≤600px) tidak membuat fokus atau konten tertutup. Pastikan tidak ada animasi/transisi yang mengganggu dan tidak ada horizontal scroll di 320px.
  - **Uji:** navigasi Tab dari awal halaman, skip link, buka/tutup dialog dengan keyboard, cek 320/390/768/1280, zoom teks 200% tidak memotong konten penting, tidak ada error console.

- [x] **5.12 QA visual menyeluruh & dokumentasi**
  - **File:** `SPEC.md`, `README.md`, `TASK.md`, `AGENTS.md`, `QA-REPORT-V4.md` (baru).
  - **Detail:** dokumentasikan design system singkat (font, palet, skala, layout sidebar, aturan komponen) di `SPEC.md`; perbarui `README.md` bila perlu; centang Tahap 5 di `TASK.md`; perbarui catatan tahap aktif di `AGENTS.md`. Tulis `QA-REPORT-V4.md` berisi hasil Playwright/manual: light/dark, desktop 1280, tablet 768, mobile 390/320, tipografi termuat offline, navigasi vertikal sidebar desktop, bottom nav mobile 5 slot dengan tombol Tambah tengah, bottom sheet filter mobile, menu aksi kartu mobile, keyboard virtual, motion/micro-interaction dan mode `prefers-reduced-motion`, semua alur v1–v4 (CRUD, filter, view, sort, paginasi, tag, backup, bookmarklet, shortcut, PWA), 0 error JavaScript, `npm test` dan `npm run check` lulus. Simpan screenshot baru tanpa menimpa laporan QA lama.
  - **Uji:** seluruh test backend lulus, `frontend npm run check` lulus, live smoke test via Express, verifikasi visual dan fungsional sesuai daftar laporan.

> **Catatan Tahap 5:** modul JS baru `frontend/js/header-menu.js` (task 5.3) dan `frontend/js/filter-sheet.js` (task 5.5) wajib dimasukkan ke precache dan versi cache `frontend/sw.js`; font baru (task 5.1) juga wajib ada di precache agar tipografi tetap sama saat offline. Task 5.7 dan 5.10 tidak menambah modul JS baru, tetapi tetap wajib menaikkan versi cache `sw.js` karena `index.html`/`style.css` berubah.

---

# V3: ONLINE MULTI-USER, AUTH & DEPLOYMENT

> **Konteks & aturan kerja:**
> - Produk v3 **bukan lagi single-user lokal**: aplikasi dapat di-deploy online, mendukung banyak pengguna dengan login, dan setiap pengguna hanya dapat mengakses datanya sendiri.
> - Tetap memakai stack yang sama: **Express + PostgreSQL `pg` SQL murni + Vanilla JS ES module tanpa framework/bundler**, `style.css` tetap satu file, tanpa ORM.
> - Dikerjakan **bertahap: spesifikasi → fondasi auth → isolasi data → frontend auth → hardening → deployment → QA**. Kerjakan **1 task per sesi/prompt**, jelaskan cara mengujinya, lalu tunggu konfirmasi sebelum lanjut.
> - Komunikasi, teks UI, pesan error, toast, dan email memakai **Bahasa Indonesia**.
> - Setiap task backend wajib menambah/memperbarui test `node:test`; setiap task frontend wajib lolos `cd frontend && npm run check` dan diuji manual/Playwright; semua UI baru harus aksesibel, berfungsi di tema terang/gelap, dan mobile 320/390 tanpa overflow.
> - **Keputusan yang sudah disepakati:**
>   - Model pendaftaran: **invite-only** — admin membuat kode/link undangan (opsional terikat email), pengguna mendaftar sendiri dengan undangan tersebut.
>   - Email: **SMTP** untuk verifikasi email, reset password, dan undangan (dependency baru: `nodemailer`).
>   - Password hashing: **argon2id** (dependency baru: `argon2`).
>   - Sesi: **cookie opaque `httpOnly`** + token acak yang di-hash di tabel `sessions` (bukan JWT, tanpa dependency session tambahan).
>   - Deployment: **VPS + Docker Compose + Caddy** (HTTPS otomatis via reverse proxy).
>   - Data lama: dipindahkan ke **akun admin pertama** lewat bootstrap; tidak ada data yang hilang.
>   - Tabel baru: `users`, `sessions`, `invites`, `auth_tokens`; aturan “1 tabel `vault_items`” dari v1–v2 digantikan aturan **semua data item wajib ter-scope `user_id`**.
>   - Role: `users.is_admin` (admin dapat mengelola undangan); tidak ada sharing/kolaborasi antar-user di V3.
> - **Urutan pengerjaan:** 0.1 → 0.2 → 0.3 → 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6 → 2.1 → 2.2 → 2.3 → 2.4 → 3.1 → 3.2 → 3.3 → 3.4 → 3.5 → 3.6 → 4.1 → 4.2 → 4.3 → 5.1 → 5.2 → 5.3 → 5.4 → 6.1 → 6.2 → 6.3 → 6.4.
> - **Catatan penting:** setiap modul JS baru (`auth.js`, `admin-invites.js`, `theme-init.js`, dst.) wajib masuk `PRECACHE_URLS` dan menaikkan `CACHE_VERSION` di `frontend/sw.js`. `/api/*` dan data pribadi pengguna **tidak boleh** pernah di-cache service worker.

## Tahap 0: Spesifikasi, Aturan & Model Ancaman

- [x] **0.1 Perbarui `SPEC.md` untuk scope V3**
  - **File:** `SPEC.md`.
  - **Detail:** ganti pernyataan “single-user lokal” menjadi aplikasi online multi-user yang dapat di-deploy; dokumentasikan alur auth (invite-only, verifikasi email, login, lupa/reset password, ganti password, logout, peran admin), tabel baru (`users`, `sessions`, `invites`, `auth_tokens`), kolom `vault_items.user_id`, daftar endpoint `/api/auth/*` dan `/api/invites/*`, aturan semua endpoint lama wajib autentikasi dan ter-scope user, arsitektur deployment VPS + Docker Compose + Caddy, serta daftar di luar scope (sharing publik, kolaborasi realtime, sinkronisasi offline tulis, OAuth/social login, 2FA, multi-tenant organisasi).
  - **Uji:** review dokumen; tidak ada kontradiksi “tanpa login”/“single-user” yang tersisa di `SPEC.md`.

- [x] **0.2 Perbarui `AGENTS.md` dan ringkasan produk di `README.md`**
  - **File:** `AGENTS.md`, `README.md`.
  - **Detail:** perbarui konteks project (V3 online multi-user dengan auth), aturan kerja baru (semua query item wajib `user_id`, route baru wajib `requireAuth`, dependency yang diizinkan `argon2` dan `nodemailer`, pelanggaran isolasi data dianggap bug kritis), struktur folder baru (`backend/src/auth/`, `backend/src/middleware/`, `backend/scripts/`), dan catatan bahwa tahap aktif adalah V3. Di `README.md`, sesuaikan deskripsi fitur dan tautan bagian baru (belum perlu detail deploy).
  - **Uji:** review dokumen; instruksi lama yang bertentangan (tanpa auth/tanpa login) sudah tidak ada.

- [x] **0.3 Buat dokumen model ancaman & checklist keamanan (`SECURITY.md`)**
  - **File:** `SECURITY.md` (baru).
  - **Detail:** tulis aset yang dilindungi (item, kredensial, sesi, token undangan/reset), aktor (anonim, user biasa, admin, penyerang), dan ancaman utama: IDOR/kebocoran antar-user, pencurian sesi/cookie, session fixation, CSRF, brute force/login abuse, enumerasi email, XSS, SSRF pada `link-preview`, penyalahgunaan import/export, kebocoran token di log, secret di repo, serta risiko deployment (port DB terbuka, tanpa HTTPS). Sertakan checklist mitigasi yang akan diverifikasi di Tahap 4 dan 6, serta kebijakan rotasi/backup DB.
  - **Uji:** review dokumen; setiap ancaman memiliki mitigasi yang jelas dan dapat diuji.

## Tahap 1: Fondasi Database & Autentikasi Backend

> **Catatan urutan migrasi:** migrasi `005` menambah `user_id` masih nullable agar data lama bisa di-backfill; `bootstrap-admin` membuat admin pertama dan mengisi `user_id` data lama; migrasi `006` baru memasang `NOT NULL`. Database baru/kosong aman menjalankan `005` → `006`; database lama wajib menjalankan bootstrap di antara keduanya (diotomatiskan di skrip deploy Tahap 5).

### 1A. Skema & utilitas auth
- [x] **1.1 Migrasi skema multi-user (`005` & `006`)**
  - **File:** `backend/migrations/005_multiuser_auth.js` (baru), `backend/migrations/006_user_id_not_null.js` (baru).
  - **Detail:** `005` membuat tabel:
    - `users` — `id SERIAL PRIMARY KEY`, `email VARCHAR(254) NOT NULL UNIQUE` (disimpan lowercase), `password_hash TEXT NOT NULL`, `display_name VARCHAR(80) NOT NULL`, `is_admin BOOLEAN NOT NULL DEFAULT false`, `email_verified_at TIMESTAMPTZ NULL`, `created_at`, `updated_at` + trigger `updated_at`.
    - `sessions` — `id BIGSERIAL PRIMARY KEY`, `token_hash CHAR(64) NOT NULL UNIQUE`, `user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `expires_at TIMESTAMPTZ NOT NULL`, `created_at`, `last_seen_at`.
    - `invites` — `id SERIAL PRIMARY KEY`, `token_hash CHAR(64) NOT NULL UNIQUE`, `email VARCHAR(254) NULL`, `created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ NULL`, `revoked_at TIMESTAMPTZ NULL`, `created_at`.
    - `auth_tokens` — `id BIGSERIAL PRIMARY KEY`, `user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `token_hash CHAR(64) NOT NULL UNIQUE`, `type VARCHAR(20) NOT NULL CHECK (type IN ('verify_email','reset_password'))`, `expires_at TIMESTAMPTZ NOT NULL`, `used_at TIMESTAMPTZ NULL`, `created_at`.
    - Tambah `vault_items.user_id INTEGER NULL REFERENCES users(id) ON DELETE CASCADE` di `005`, beserta index `(user_id, deleted_at, created_at DESC)`, `(user_id, favorite)`, `(user_id, archived)`, `(user_id, type)`; index GIN tag & `search_vector` tetap dipertahankan. `006` mengubah `user_id` menjadi `NOT NULL` (down: kembalikan nullable). Sertakan down migration yang bersih.
  - **Uji:** `cd backend && npm test` (database test kosong lolos `005`→`006`); uji manual `migrate:up`/`migrate:down` bolak-balik di database sekali pakai; pastikan index dan FK terbentuk.

- [x] **1.2 Utilitas auth, konfigurasi baru & skrip bootstrap admin**
  - **File:** `backend/package.json`, `backend/src/config.js`, `backend/src/auth/password.js`, `backend/src/auth/tokens.js`, `backend/src/auth/cookies.js`, `backend/src/auth/mailer.js`, `backend/src/auth/validate.js`, `backend/scripts/bootstrap-admin.js` (semua modul baru kecuali config/package), `backend/.env.example`.
  - **Detail:** pasang dependency `argon2` dan `nodemailer`. Buat helper:
    - `password.js` — `hashPassword` (argon2id, parameter aman mis. memoryCost 19456/timeCost 2/parallelism 1) dan `verifyPassword`.
    - `tokens.js` — `generateToken()` (32 byte acak base64url), `hashToken()` (SHA-256 hex untuk disimpan), `generateInviteToken`, `generateAuthToken`.
    - `cookies.js` — parse cookie request tanpa dependency, set/clear cookie `vault_session` dengan `HttpOnly; SameSite=Lax; Path=/; Max-Age` dan `Secure` sesuai konfigurasi.
    - `mailer.js` — transport `nodemailer` dari env; fungsi `sendVerificationEmail`, `sendPasswordResetEmail`, `sendInviteEmail` berisi tautan `${APP_BASE_URL}/...`; dukung `MAIL_TRANSPORT=json`/memory untuk test agar email dapat diperiksa tanpa jaringan.
    - `validate.js` — normalisasi email lowercase/trim, validasi format email, panjang password 10–128, `displayName` 1–80, `cleanDisplayName`.
    - `config.js` — tambah `NODE_ENV`, `APP_BASE_URL`, `COOKIE_SECURE` (default `true` di production), `TRUST_PROXY`, `SESSION_TTL_DAYS` (default 30), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`; validasi gagal-cepat untuk nilai yang terisi/required di production.
    - `scripts/bootstrap-admin.js` + script npm `bootstrap:admin` — membaca `ADMIN_EMAIL`/`ADMIN_PASSWORD`, membuat admin (argon2id) jika belum ada, menugaskan semua `vault_items` dengan `user_id IS NULL` ke admin tersebut, idempoten, gagal dengan pesan jelas bila env tidak lengkap dan belum ada admin. Tambah `argon2`/`nodemailer` dan variabel baru ke `.env.example`.
  - **Uji:** unit test hash/verify password, token unik & hash, parser cookie, validasi email/password; test config invalid gagal; test bootstrap di DB test (admin dibuat, item lama ter-backfill, jalan dua kali tidak duplikat); `npm test` lama tetap lulus setelah setup test memakai bootstrap yang sesuai.

### 1B. Sesi & endpoint autentikasi
- [x] **1.3 Manajemen sesi, middleware `requireAuth`, `GET /api/auth/me` & logout**
  - **File:** `backend/src/auth/session.js` (baru), `backend/src/middleware/requireAuth.js` (baru), `backend/src/routes/auth.js` (baru), `backend/src/app.js`, `backend/test/auth-session.test.js` (baru).
  - **Detail:** `session.js` — `createSession(userId)` membuat token baru + simpan hash + `expires_at`, `findUserBySession(token)` join `users` dan cek belum kedaluwarsa, `revokeSession(token)`, `revokeUserSessions(userId, { exceptToken })`, `deleteExpiredSessions()`; perbarui `last_seen_at` secara hemat. `requireAuth` membaca cookie, memvalidasi sesi, mengisi `req.user = { id, email, display_name, is_admin, email_verified_at }` dan `req.sessionTokenHash`; gagal → `401 { "error": "Autentikasi diperlukan." }`. Route `GET /api/auth/me` mengembalikan user (tanpa `password_hash`), `POST /api/auth/logout` menghapus sesi dan mengosongkan cookie. Mount router `/api/auth` di `app.js` tanpa mengubah route lama dulu.
  - **Uji:** test login-session (buat user di DB): cookie `HttpOnly`/`SameSite=Lax`, sesi valid mengembalikan `me`, sesi kedaluwarsa/dicabut ditolak `401`, logout menghapus baris sesi & cookie, `password_hash` tidak pernah ikut respons.

- [x] **1.4 API admin untuk undangan (`/api/invites`)**
  - **File:** `backend/src/middleware/requireAdmin.js` (baru), `backend/src/routes/invites.js` (baru), `backend/src/app.js`, `backend/test/invites.test.js` (baru).
  - **Detail:** mount `/api/invites` dengan `requireAuth` + `requireAdmin` (`403` untuk non-admin). `GET /api/invites` — daftar undangan (id, email, status `pending|used|expired|revoked`, `created_at`, `expires_at`, `used_at`, `revoked_at`) tanpa `token_hash`. `POST /api/invites` — body `{ email? }` (opsional, validasi format jika diisi); buat token acak, simpan hash, berlaku default 7 hari; kirim email undangan lewat `sendInviteEmail` bila email diisi; respons `201` berisi metadata + `inviteUrl` (`${APP_BASE_URL}/?invite=<token>`) **hanya sekali** saat dibuat. `DELETE /api/invites/:id` — mencabut undangan `pending` (`revoked_at`), `404` bila tidak ada. Semua error JSON.
  - **Uji:** `npm test` — non-admin `403`, tanpa sesi `401`, admin membuat undangan (email terkirim versi mock / `inviteUrl` ada dan token mentah tidak tersimpan di DB), daftar tidak membocorkan token, undangan `used`/`expired`/`revoked` tidak bisa dipakai, `404` untuk id invalid.

- [x] **1.5 Registrasi invite-only & verifikasi email**
  - **File:** `backend/src/routes/auth.js`, `backend/src/auth/register.js` (opsional helper), `backend/test/auth-register.test.js` (baru).
  - **Detail:** `POST /api/auth/register` — body `{ token, email, password, displayName }`: validasi undangan ada, belum dipakai/dicabut/kedaluwarsa; jika undangan terikat email, email harus cocok (case-insensitive); email unik; password & displayName sesuai `validate.js`; buat user `email_verified_at = NULL`; tandai undangan `used_at` dan buat `auth_tokens` tipe `verify_email` (berlaku 24 jam) + kirim email **dalam transaksi/kompensasi yang aman**; respons `201 { "message": "Akun dibuat. Silakan verifikasi email Anda." }` tanpa mengembalikan token. `POST /api/auth/verify-email` — body `{ token }`: token valid & belum dipakai → set `email_verified_at`, tandai `used_at`, hapus token verifikasi lain; respons sukses; token salah/kedaluwarsa/terpakai → `400`. `POST /api/auth/resend-verification` — body `{ email }`, selalu respons generik `200`, rate-limited, hanya mengirim bila user ada dan belum terverifikasi.
  - **Uji:** `npm test` — registrasi sukses dengan undangan, undangan kedaluwarsa/terpakai/dicabut ditolak, email tidak cocok ditolak, email duplikat ditolak, password lemah `400`, login user belum terverifikasi ditolak, verifikasi sekali pakai, resend tidak membocorkan keberadaan akun, email verifikasi terkirim ke mock dengan tautan `APP_BASE_URL`.

- [x] **1.6 Login, rate limit, lupa/reset password & ganti password**
  - **File:** `backend/src/routes/auth.js`, `backend/src/rateLimit.js` (baru), `backend/test/auth-login.test.js` (baru), `backend/test/auth-password.test.js` (baru).
  - **Detail:** buat `rateLimit.js` — limiter fixed-window in-memory yang dapat dikonfigurasi (key + limit + windowMs), mengembalikan `429` JSON + header `Retry-After`, punya fungsi reset untuk test. Endpoint:
    - `POST /api/auth/login` — `{ email, password }`; pesan gagal generik `401 { "error": "Email atau kata sandi salah." }`; tolak user belum terverifikasi dengan pesan jelas; rotasi sesi (buat sesi baru, hapus sesi lama bila ada cookie); set cookie; rate limit per IP+email (mis. 5 percobaan gagal/15 menit) dan per IP.
    - `POST /api/auth/forgot-password` — `{ email }`; selalu respons generik `200`; bila user ada, buat token `reset_password` berlaku 60 menit + kirim email; rate-limited.
    - `POST /api/auth/reset-password` — `{ token, password }`; validasi token sekali pakai & kedaluwarsa; update `password_hash`, tandai token terpakai, cabut semua sesi user.
    - `POST /api/auth/change-password` — wajib `requireAuth`, body `{ currentPassword, newPassword }`; verifikasi password lama, update hash, cabut sesi lain selain sesi saat ini.
  - **Uji:** `npm test` — login sukses set cookie sesuai atribut, password salah generik, verifikasi belum selesai ditolak, rate limit `429` + `Retry-After`, forgot tidak membocorkan email terdaftar, token reset sekali pakai & kedaluwarsa, reset mencabut semua sesi, change-password menolak password lama salah dan mencabut sesi lain, hash tersimpan sebagai argon2id.

## Tahap 2: Isolasi Data per-User pada API Lama

- [x] **2.1 Scope `items` ke pemilik & helper auth untuk test**
  - **File:** `backend/src/routes/items.js`, `backend/src/app.js`, `backend/test/helpers/auth.js` (baru), `backend/test/items-isolation.test.js` (baru), test items terkait disesuaikan.
  - **Detail:** mount `requireAuth` pada `/api/items`. Semua query `GET` (daftar, `search`, filter, sort, paginasi, `X-Total-Count`), `GET /:id`, `POST` (set `user_id = req.user.id`), `PUT`, `PATCH`, `DELETE` (soft & permanen), dan `POST /:id/restore` wajib memfilter `user_id = req.user.id`. Resource milik user lain diperlakukan seperti tidak ada → `404`. Buat helper test `auth.js` untuk membuat user/admin + sesi/cookie login agar test lama ringkas. Bentuk respons item tidak berubah.
  - **Uji:** `npm test` — user A CRUD normal; user B tidak melihat item A di daftar/pencarian/filter/tag count, mendapat `404` saat `GET/PUT/PATCH/DELETE/restore` id milik A, dan item A tidak berubah setelah percobaan B; tanpa sesi semua endpoint `401`.

- [x] **2.2 Scope `tags`, autentikasi & rate limit `link-preview`**
  - **File:** `backend/src/routes/tags.js`, `backend/src/routes/linkPreview.js`, `backend/src/app.js`, `backend/test/tags-isolation.test.js` (baru), `backend/test/linkPreview.test.js` (update).
  - **Detail:** `GET/PUT/DELETE /api/tags` wajib `requireAuth` dan hanya menghitung/mengubah item milik `req.user.id` (rename/merge/hapus tidak menyentuh item user lain). `GET /api/link-preview` wajib `requireAuth`, tambah rate limit per user/IP (mis. 20 request/menit) → `429`, pertahankan seluruh validasi & proteksi SSRF yang ada. `GET /api/health` tetap publik.
  - **Uji:** `npm test` — tag user A tidak terlihat/diubah oleh user B, rename/merge/hapus hanya memengaruhi item pemilik, link-preview tanpa sesi `401`, melebihi limit `429`, test SSRF/parser lama tetap lulus.

- [x] **2.3 Scope backup export/import per-user**
  - **File:** `backend/src/routes/backup.js`, `backend/src/app.js`, `backend/test/backup.test.js` (update), `backend/test/backup-isolation.test.js` (baru).
  - **Detail:** mount `requireAuth`; `GET /api/backup/export` hanya mengekspor item milik `req.user.id` (termasuk arsip/sampah), urut `id ASC`; `POST /api/backup/import` validasi tetap semua-atau-tidak-sama-sekali, `mode: replace` hanya menghapus item milik user yang login, `merge` insert dengan `user_id = req.user.id`; abaikan `id` dan `user_id` dari payload; pertahankan timestamp bila valid; transaksi & batas ukuran body tetap. Format backup tetap `{ version: 1, exportedAt, items }` (tanpa data user lain).
  - **Uji:** `npm test` — export tidak memuat item user lain; replace milik A tidak menghapus/mengubah item B; merge A menambah milik A saja; payload dengan `user_id` user lain diabaikan; impor invalid tidak mengubah data; tanpa sesi `401`.

- [x] **2.4 Regresi seluruh test backend di bawah autentikasi**
  - **File:** seluruh `backend/test/*.test.js` yang terdampak, `backend/test/helpers/db.js` bila perlu.
  - **Detail:** sesuaikan semua suite lama (`items`, `notes`, `patch-item`, `search`, `trash`, `tags`, `backup`, `linkPreview`, `static-pwa`) agar berjalan dengan user terautentikasi; tambah pemeriksaan `401` untuk setiap endpoint terlindungi; pastikan `/api/*` tak dikenal tetap `404` JSON, `/api/health` tetap publik, aset statis & test PWA tetap lulus; tidak ada kebocoran `password_hash` di respons mana pun.
  - **Uji:** `cd backend && npm test` — seluruh suite lulus, 0 gagal, 0 test dilewati karena auth.

## Tahap 3: Frontend Auth & Pengalaman Multi-User

- [x] **3.1 Perluas wrapper API frontend untuk auth & penanganan `401`**
  - **File:** `frontend/js/api.js`.
  - **Detail:** tambah fungsi `fetchMe`, `login`, `register`, `logout`, `verifyEmail`, `resendVerification`, `forgotPassword`, `resetPassword`, `changePassword`, `fetchInvites`, `createInvite`, `revokeInvite`; semua request memakai `credentials: 'same-origin'` (cookie sesi); error `401` pada endpoint terproteksi memicu handler global `onUnauthorized` (didaftarkan dari `main.js`/`auth.js`) tanpa memicu untuk endpoint auth (login/register/lupa password); pesan error `429` menampilkan pesan ramah (“Terlalu banyak percobaan. Coba lagi beberapa saat lagi.”); pesan error lain tetap Bahasa Indonesia.
  - **Uji:** `cd frontend && npm run check`; tidak ada pemanggil lama yang rusak; panggilan API lama tetap mengirim ke path yang sama.

- [x] **3.2 UI layar autentikasi (masuk, daftar via undangan, lupa/reset password, verifikasi)**
  - **File:** `frontend/index.html`, `frontend/style.css`, `frontend/js/dom.js`, `frontend/js/auth-view.js` (baru).
  - **Detail:** tambah tampilan auth terpisah dari shell utama (shell aplikasi tersembunyi sampai login) dengan gaya **Arsip Editorial** (kertas, heading serif, hairline, tanpa shadow tebal), tema terang/gelap, dan mobile 320/390 tanpa overflow:
    - Form **Masuk** (email, password, tautan lupa password, tautan ke daftar).
    - Form **Daftar** (nama, email, password, konfirmasi password, kode undangan dari `?invite=` yang bisa di-paste; tampilkan pesan bila undangan tidak valid).
    - Form **Lupa password** & **Reset password** (token dari `?reset=`), form **Verifikasi email** (token dari `?verify=` / status berhasil-gagal).
    - Semua form Bahasa Indonesia, pesan error inline, status loading (`disabled` + teks “Memproses…”), fokus ke field tidak valid pertama, Enter submit, label/aria jelas, input 16px di mobile.
    - Tautan/istilah tidak boleh menyebut “lokal”/“single-user”.
  - **Uji:** `npm run check`; buka tiap tampilan di 320/390/1280 terang & gelap tanpa overflow; keyboard Tab/Escape bekerja; validasi klien dan error server tampil inline; token dari query URL terisi otomatis.

- [x] **3.3 Controller auth, boot guard & pembersihan state saat logout**
  - **File:** `frontend/js/auth.js` (baru), `frontend/js/main.js`, `frontend/js/state.js`, `frontend/js/dom.js`, `frontend/sw.js`.
  - **Detail:** ubah boot `main.js`: tampilkan status memuat → panggil `fetchMe`; bila terautentikasi isi `state.user` lalu inisialisasi modul aplikasi seperti sebelumnya; bila `401` tampilkan layar auth dan **jangan** memuat data/filter aplikasi. Simpan `next` internal (mis. `?next=/` atau query asli) untuk kembali setelah login/verifikasi, validasi hanya path internal (diawali `/`, bukan `//`). Tangani `onUnauthorized`: bersihkan state, tampilkan layar login + toast “Sesi Anda berakhir. Silakan masuk kembali.”. `logout()` memanggil API, mengosongkan cookie sesi, mereset state/DOM, menghapus data pribadi di `localStorage`/`sessionStorage` milik aplikasi (bukan preferensi tema global), menutup dialog yang terbuka, lalu menampilkan layar auth. Sinkronkan logout antar-tab via `BroadcastChannel`/event `storage` bila mudah. Tambahkan `/js/auth.js` & `/js/auth-view.js` ke precache `sw.js` dan naikkan `CACHE_VERSION`.
  - **Uji:** `npm run check`; muat halaman tanpa sesi → hanya layar login, tidak ada request data `/api/items`; setelah login → shell tampil normal; reload tetap login; sesi dicabut/kedaluwarsa → `401` memicu layar login dan data lama hilang; logout di satu tab mengosongkan sesi di tab lain; precache SW memuat modul baru.

- [x] **3.4 Menu pengguna, logout & dialog ganti password di header**
  - **File:** `frontend/index.html`, `frontend/js/header-menu.js`, `frontend/js/dom.js`, `frontend/style.css`, `frontend/js/main.js`, `frontend/sw.js`.
  - **Detail:** di menu utilitas **Lainnya** (desktop popover, mobile bottom sheet) tambah bagian akun: nama/email pengguna yang login, tombol **Ganti password**, dan tombol **Keluar**. Ganti password membuka dialog baru `#change-password-dialog` (password saat ini, password baru, konfirmasi) dengan validasi, busy state, error inline, sukses toast “Password berhasil diubah.”, focus trap/Escape/klik backdrop/fokus kembali; setelah sukses form dikosongkan. Logout meminta konfirmasi lewat dialog kustom (bukan `window.confirm`) atau tombol dengan busy state, memanggil `logout()`, menampilkan toast “Anda telah keluar.”. Semua ID lama menu dipertahankan; tetap rapi di 320/390. Naikkan versi cache karena HTML/CSS berubah.
  - **Uji:** `npm run check`; menu menampilkan nama/email; ganti password sukses/gagal dengan jelas; logout bersih dan kembali ke layar masuk; Escape/backdrop/focus trap lulus; terang/gelap dan mobile 320 tanpa overflow.

- [x] **3.5 UI admin: kelola undangan**
  - **File:** `frontend/index.html`, `frontend/js/admin-invites.js` (baru), `frontend/js/dom.js`, `frontend/js/main.js`, `frontend/style.css`, `frontend/sw.js`.
  - **Detail:** tambah tombol **Kelola undangan** di menu utilitas **hanya untuk `state.user.is_admin`** yang membuka dialog `#invites-dialog`. Isi: daftar undangan (email atau “Tanpa email”, status dalam Bahasa Indonesia: Menunggu/Terpakai/Kedaluwarsa/Dicabut, tanggal kedaluwarsa), form buat undangan (email opsional) → setelah sukses tampilkan **tautan undangan sekali tampil** + tombol salin (pakai `copyText`) dan peringatan bahwa tautan tidak ditampilkan lagi; aksi cabut undangan pending dengan konfirmasi inline di baris; busy state, error inline, toast, refresh daftar; dialog aksesibel (focus trap, Escape, backdrop, fokus kembali). Non-admin tidak melihat tombol dan API tetap `403`.
  - **Uji:** `npm run check`; admin membuat undangan dengan/tanpa email, menyalin tautan, mencabut undangan; non-admin tidak melihat tombol; error jaringan tampil inline; keyboard & mobile 320/390 lulus; modul baru masuk precache dan versi cache naik.

- [x] **3.6 Bookmarklet lintas login & penyesuaian PWA multi-user**
  - **File:** `frontend/js/bookmarklet.js`, `frontend/js/main.js`, `frontend/js/auth.js`, `frontend/js/pwa.js`, `frontend/sw.js`, `frontend/index.html` (bila perlu), `frontend/style.css`.
  - **Detail:** simpan parameter `?add=1&url=…&title=…` (dan parameter filter lain) ke `next` saat pengguna belum login, arahkan ke layar masuk, lalu setelah login/verifikasi buka dialog tambah dengan prefill seperti perilaku v2; validasi URL tetap hanya `http`/`https` dan path internal. Pastikan parameter sensitif tidak bocor di cache. PWA: service worker tetap hanya meng-cache shell/aset statis — **tidak** meng-cache `/api/*` atau respons berisi data pengguna; saat logout tidak ada data pengguna yang tersisa di Cache Storage; saat offline dan belum login tampilkan pesan koneksi yang jelas (bukan data basi); sesuaikan teks banner offline bila perlu; perbarui `PRECACHE_URLS` (semua modul baru) dan `CACHE_VERSION`.
  - **Uji:** `npm run check`; bookmarklet dari halaman lain saat belum login → login → dialog tambah terbuka terisi URL+judul; saat sudah login langsung terbuka; cache SW tidak berisi `/api/*`/data pengguna (cek DevTools/Playwright); offline menampilkan shell + pesan yang benar; desktop & mobile 390/320 tanpa error console.

## Tahap 4: Hardening Keamanan

- [x] **4.1 CSRF/Origin check, security headers & CSP tanpa inline script**
  - **File:** `backend/src/app.js`, `backend/src/security.js` (baru), `frontend/index.html`, `frontend/js/theme-init.js` (baru), `frontend/sw.js`, `backend/test/security-headers.test.js` (baru).
  - **Detail:** pindahkan skrip tema inline di `<head>` ke file eksternal kecil `frontend/js/theme-init.js` (dimuat blocking sebelum CSS/body agar tidak flash tema; masuk precache `sw.js` + naikkan versi). Tambah middleware keamanan di Express: `Content-Security-Policy` ketat (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`; audit bila ada atribut `style`/inline handler yang perlu disesuaikan), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Strict-Transport-Security` saat production. Tambah pemeriksaan `Origin`/`Referer` untuk request non-GET/HEAD/OPTIONS ke `/api/*` (tolak `403` bila origin tidak sesuai `APP_BASE_URL` di production). CORS tetap nonaktif untuk mode single-origin produksi. Pastikan aset statis, service worker, manifest, font, dan API tetap berjalan.
  - **Uji:** `npm test` — header keamanan hadir di respons HTML & API, tidak ada `unsafe-inline` di CSP, POST lintas-origin ditolak `403`, request same-origin lolos; `npm run check`; tema tetap tanpa flash dan dimuat saat offline; tidak ada error console/CSP di browser.

- [x] **4.2 Konfigurasi produksi, healthcheck DB & pengerasan sesi/server**
  - **File:** `backend/src/config.js`, `backend/src/app.js`, `backend/src/server.js`, `backend/src/db.js`, `backend/src/auth/session.js`, `backend/src/auth/mailer.js`, `backend/.env.example`, `backend/test/config.test.js` (baru), `backend/test/health.test.js` (baru/update).
  - **Detail:** finalisasi validasi config: di production wajib `APP_BASE_URL` ber-`https`, `COOKIE_SECURE=true`, SMTP lengkap kecuali `MAIL_TRANSPORT=json` untuk test, `TRUST_PROXY` valid (boolean/angka), `SESSION_TTL_DAYS` angka wajar; jangan pernah mencetak secret saat error. `GET /api/health` memeriksa koneksi DB: `200 { "status": "ok", "db": "ok" }` atau `503 { "status": "error", "db": "down" }` (tetap publik, tanpa detail internal). Server: hormati `trust proxy`, tutup server + pool saat SIGINT/SIGTERM, jadwalkan pembersihan berkala sesi/token kedaluwarsa (interval `.unref()`), tangani error pool. Handler error global tidak membocorkan stack/query/secret ke klien; log error tanpa token/password/cookie. `mailer.js` memastikan koneksi SMTP aman (TLS bila tersedia) dan error pengiriman tidak membuat endpoint bocor detail.
  - **Uji:** `npm test` — validasi config menolak kombinasi tidak aman di production, health `200` saat DB hidup dan `503` saat koneksi DB diputus/disimulasikan, pembersihan sesi kedaluwarsa bekerja, graceful shutdown menutup pool, error 500 tidak memuat stack.

- [x] **4.3 Audit & test keamanan auth end-to-end (backend)**
  - **File:** `backend/test/auth-security.test.js` (baru), `backend/test/idor.test.js` (baru), pembaruan kecil pada modul yang ditemukan bermasalah.
  - **Detail:** verifikasi otomatis untuk seluruh daftar `SECURITY.md`: session fixation (login membuat token sesi baru), sesi kedaluwarsa/dicabut/di-logout ditolak, cookie `HttpOnly`/`SameSite`/`Secure` di production, rate limit login/forgot/resend/register/link-preview `429` + `Retry-After`, pesan generik login/forgot/resend (tidak membocorkan akun), token reset/verifikasi/undangan sekali pakai & kedaluwarsa, undangan terikat email tidak bisa dipakai email lain, reset password mencabut semua sesi, change-password mencabut sesi lain, tidak ada `password_hash`/`token_hash` di respons/log, Origin salah ditolak, dan uji IDOR menyeluruh semua endpoint item/tag/backup untuk dua user. Perbaiki temuan yang muncul.
  - **Uji:** `cd backend && npm test` — seluruh test keamanan & IDOR lulus; tinjau manual checklist `SECURITY.md` sebelum lanjut deployment.

## Tahap 5: Deployment VPS (Docker Compose + Caddy)

- [ ] **5.1 Dockerfile produksi & urutan migrasi/bootstrap aman**
  - **File:** `backend/Dockerfile`, `backend/docker-entrypoint.sh` (baru), `backend/package.json`, `.dockerignore`.
  - **Detail:** sesuaikan image produksi (node:22 alpine atau slim; pastikan `argon2` native terpasang dengan benar — prebuilt atau build stage dengan toolchain lalu prune), jalankan sebagai user non-root (`node`), hanya dependency produksi (`npm ci --omit=dev`), salin `src`, `migrations`, `scripts`, dan `frontend`, set `NODE_ENV=production`, tambah `HEALTHCHECK` ke `/api/health`. Buat entrypoint yang menunggu/tolerant terhadap DB (compose healthcheck), lalu menjalankan urutan aman: migrasi sampai `005_multiuser_auth` → `node scripts/bootstrap-admin.js` (idempoten; membuat admin + backfill data lama; bila admin sudah ada/env kosong lanjut) → migrasi `006` ke atas → `exec node src/server.js`. Tambah script npm terkait bila perlu. Pastikan image dapat dibangun dan container berjalan tanpa root.
  - **Uji:** `docker build` sukses; jalankan container dengan DB kosong dan dengan DB berskema lama berisi item → 005, bootstrap, 006, server hidup; cek proses bukan root dan `/api/health` merespons.

- [ ] **5.2 Compose produksi + Caddy HTTPS**
  - **File:** `docker-compose.prod.yml` (baru), `Caddyfile` (baru), `.env.production.example` (baru), `.dockerignore` (update bila perlu).
  - **Detail:** compose produksi berisi service `db` (Postgres 16, volume persisten, healthcheck `pg_isready`, **tanpa** `ports` publik), `backend` (build Dockerfile, `env_file`, `PGHOST=db`, `depends_on: service_healthy`, `expose: 3000`, tanpa port host, restart unless-stopped), dan `caddy` (image `caddy:2-alpine`, publish `80:80` & `443:443`, volume `caddy_data`/`caddy_config`, `Caddyfile`, `depends_on: backend`). `Caddyfile` memakai domain dari env (`{$DOMAIN}`), `reverse_proxy backend:3000`, HTTPS otomatis, kompresi. Contoh env produksi memuat `DOMAIN`, `APP_BASE_URL=https://...`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `POSTGRES_*`, `ADMIN_EMAIL`/`ADMIN_PASSWORD` (hanya bootstrap), SMTP, `MAIL_FROM`. Jangan menaruh secret nyata di repo. Dokumentasikan firewall: hanya 22 (dibatasi), 80, 443 terbuka; port 5432 & 3000 tidak dipublikasikan.
  - **Uji:** `docker compose -f docker-compose.prod.yml config` valid; smoke test lokal dengan domain/host uji (atau override) — Caddy meneruskan HTTPS, cookie `Secure` terpasang, backend & DB sehat; `docker compose ps` semua service healthy.

- [ ] **5.3 Env pengembangan lokal & pembaruan `docker-compose.yml`**
  - **File:** `docker-compose.yml`, `backend/.env.example`, `README.md` (bagian menjalankan lokal).
  - **Detail:** perbarui `.env.example` dengan seluruh variabel V3 (nilai aman untuk dev: `COOKIE_SECURE=false` di localhost, `APP_BASE_URL=http://localhost:3000`, SMTP dev opsional/Mailpit, `ADMIN_EMAIL`/`ADMIN_PASSWORD`). Sesuaikan compose pengembangan agar backend menjalankan entrypoint yang sama (migrasi → bootstrap → server) dan tetap bisa dipakai tanpa Caddy. Dokumentasikan di README cara lokal: siapkan `.env`, jalankan DB/compose, bootstrap admin pertama, opsi Mailpit untuk menangkap email di dev, lalu buka `http://localhost:3000` dan login sebagai admin. Pastikan alur pengembangan tidak memaksa HTTPS.
  - **Uji:** `docker compose config`; jalankan lokal sesuai README dari DB kosong → admin dibuat → bisa login → buat undangan → daftar user kedua; email dev tertangkap Mailpit/mock; `npm test` & `npm run check` tetap lulus.

- [ ] **5.4 Dokumentasi deployment, backup & operasional (`DEPLOY.md`)**
  - **File:** `DEPLOY.md` (baru), `README.md`, `SPEC.md`, `AGENTS.md`.
  - **Detail:** tulis panduan lengkap Bahasa Indonesia: persiapan VPS & domain/DNS, instalasi Docker, konfigurasi provider SMTP (SPF/DKIM/DMARC, `MAIL_FROM`), menyiapkan `.env` produksi, perintah deploy pertama (`docker compose -f docker-compose.prod.yml up -d --build`), membuat/memeriksa admin, membuat undangan pertama, alur update/deploy berikutnya, migrasi & rollback, melihat log, healthcheck, hardening SSH/firewall. Sertakan prosedur **backup database** (`pg_dump` terjadwal via cron + salinan offsite) dan **restore** yang sudah diuji, serta troubleshooting umum (email tidak masuk, 502, cookie tidak tersetel, HTTPS gagal). Perbarui README (bagian fitur online, tautan ke `DEPLOY.md`, catatan keamanan) dan SPEC (deployment). Jangan menaruh kredensial nyata di dokumen.
  - **Uji:** ikuti panduan dari nol di lingkungan uji/VPS bila memungkinkan; verifikasi perintah backup menghasilkan file dan restore ke DB bersih memulihkan data (termasuk user & item); review kelengkapan tautan dokumentasi.

## Tahap 6: QA, E2E Otomatis & CI

- [ ] **6.1 Perbarui CI backend untuk suite V3**
  - **File:** `.github/workflows/ci.yml`, `backend/test/setup-db.js`, konfigurasi test lain bila perlu.
  - **Detail:** pastikan CI menjalankan seluruh suite backend V3 (`auth`, `invites`, `isolasi`, `security`) dengan env test yang benar (`NODE_ENV=test`, `MAIL_TRANSPORT=json`, `APP_BASE_URL=http://localhost:3000`, `COOKIE_SECURE=false`, dsb.) dan PostgreSQL service; setup DB test membuat skema `001`–`006`; pertahankan job `frontend-check`. Tambah langkah CI untuk memvalidasi `docker compose -f docker-compose.prod.yml config` bila memungkinkan. Pastikan tidak ada test yang bergantung jaringan/SMTP nyata.
  - **Uji:** workflow CI lulus di push/PR; `cd backend && npm test` dan `cd frontend && npm run check` lulus lokal dengan env yang sama.

- [ ] **6.2 Siapkan Playwright E2E + alur auth & undangan (termasuk Mailpit)**
  - **File:** folder `e2e/` (baru: `package.json`, `playwright.config.js`, `fixtures/`, `tests/auth.spec.js`), `.github/workflows/ci.yml` (job baru `e2e`), skrip pendukung seed/reset DB.
  - **Detail:** siapkan Playwright (Chromium) sebagai devDependency di folder `e2e/` (bukan dependency runtime aplikasi) dan jalankan di CI dengan service Postgres + **Mailpit** (SMTP `1025`, API `8025`) untuk menangkap email. Skrip E2E menyalakan server Express + DB test bersih, bootstrap admin. Skenario: admin login → buat undangan (dengan email) → tautan undangan disalin → buka di konteks browser baru → daftar → ambil email verifikasi dari Mailpit → verifikasi → login → logout; lupa password → ambil email reset dari Mailpit → reset → login dengan password baru; ganti password; akses halaman saat belum login menampilkan layar masuk dan tidak memuat data; parameter `?add=...` bookmarklet dipertahankan melewati login dan membuka dialog tambah terisi.
  - **Uji:** `npm run test:e2e` lokal & CI lulus; 0 error console tak terduga; email benar-benar tertangkap Mailpit; screenshot kegagalan tersimpan sebagai artifact CI.

- [ ] **6.3 E2E isolasi multi-user, PWA, mobile & regresi v1–v2**
  - **File:** `e2e/tests/isolation.spec.js`, `e2e/tests/pwa-multi-user.spec.js`, `e2e/tests/regression.spec.js`, `.github/workflows/ci.yml` (bila perlu update).
  - **Detail:** skenario:
    - **Isolasi:** user A membuat bookmark & snippet (tag, favorit, arsip, sampah); user B login di konteks terpisah melihat daftar kosong, tidak menemukan item A lewat UI maupun request ID langsung (`404`); export A tidak memuat item B; import `replace` A tidak memengaruhi B.
    - **PWA & cache:** service worker mengontrol halaman, `Cache Storage` hanya berisi aset shell dan **tidak** berisi `/api/*`/data pengguna; logout tidak menyisakan data pribadi; offline menampilkan shell + pesan koneksi yang benar dan setelah online/login data kembali normal; banner pembaruan & tombol pasang tetap berfungsi.
    - **Responsif & tema:** login, daftar, undangan, dialog ganti password, dan aplikasi utama di 1280/768/390/320 terang & gelap tanpa overflow horizontal; dialog fokus/Escape/backdrop.
    - **Regresi:** CRUD, pencarian FTS, filter/URL, sort, paginasi, manajemen tag, trash/restore/hapus permanen, backup merge/replace, bookmarklet, shortcut keyboard, dan fitur v1–v2 lain di bawah sesi login.
  - **Uji:** seluruh spec E2E lulus lokal & CI; 0 error JavaScript tak terduga; artifact screenshot/video untuk kegagalan.

- [ ] **6.4 QA menyeluruh, dokumentasi final & laporan QA V5**
  - **File:** `SPEC.md`, `README.md`, `AGENTS.md`, `TASK.md`, `QA-REPORT-V5.md` (baru).
  - **Detail:** perbarui `SPEC.md` dengan hasil akhir (endpoint, env, deployment, security), `README.md` (ringkasan V3, cara cepat lokal & produksi, tautan `DEPLOY.md`, keamanan), `AGENTS.md` (status tahap V3 selesai, aturan baru), centang seluruh task V3 di `TASK.md` setelah lulus. Tulis `QA-REPORT-V5.md` berisi: jumlah test backend & E2E, hasil verifikasi header/CSP/cookie/rate limit/IDOR, hasil uji deploy produksi lokal (compose + Caddy + HTTPS/cookie Secure) atau batasannya, backup/restore, tema & mobile 320/390, PWA cache bersih, 0 error JavaScript, `npm test` dan `npm run check` lulus, serta keterbatasan (mis. email diuji via Mailpit/mock, belum diuji dengan provider SMTP nyata/domain produksi nyata). Simpan screenshot QA baru di folder terpisah (mis. `screenshots/qa-v5/`) dan **jangan menimpa laporan QA lama** (`QA-REPORT.md`–`QA-REPORT-V4.md`).
  - **Uji:** seluruh test backend, `frontend npm run check`, dan E2E lulus; live smoke test lokal & compose produksi; review dokumen tidak ada pernyataan “single-user lokal” yang masih berlaku untuk V3.
