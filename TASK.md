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
- [ ] **2.5 Modul form item, autofill judul & dialog hapus** — Pecah `js/item-form.js` (validasi field, tukar field URL/kode, input tag + chip + saran, mode tambah/edit, snapshot dirty guard + `#discard-prompt`, simpan dengan error inline/retry, `startEditingItem`), `js/title-autofill.js` (`getValidBookmarkUrl`, loading/error inline, pengabaian respons lama, tombol **"Ambil judul"** di mode edit), dan `js/delete-dialog.js` (dialog hapus, busy state, error inline, retry). Gunakan helper dari `js/dialogs.js`. **Uji:** regresi autofill judul, dirty guard, tambah/edit bookmark & snippet, validasi, error simpan, dialog hapus + Escape/Batal/retry.
- [ ] **2.6 Entrypoint akhir, cek sintaks & QA regresi penuh** — Rampingkan `js/main.js` sehingga hanya berisi import, wiring callback (`onTagSelect`, refresh tag, refresh daftar), dan pemanggilan `init*`; pastikan tidak ada duplikasi fungsi atau kode mati. Hapus `frontend/app.js` lama bila masih ada. Tambahkan daftar isi komentar di bagian atas `style.css` (opsional, tidak memecah file) dan script cek sintaks (`node --check js/*.js` via `frontend/package.json`) yang bisa dipanggil CI. Jalankan QA regresi menyeluruh seperti Tahap 5 sebelumnya (tema, preview, autofill, dirty guard, filter/URL, modal, hapus, toast, error state, mobile 390/320 tanpa overflow, 0 error JavaScript, route `/api/*` 404 JSON tetap aman).
/