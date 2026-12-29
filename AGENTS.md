# AGENTS.md — Bookmark & Snippet Vault

## Konteks Project
Aplikasi web fullstack **single-user lokal** (tanpa login/auth, tanpa sinkronisasi antar-perangkat) untuk menyimpan, mencari, dan mengelola bookmark URL serta potongan kode.
- Sumber spesifikasi: `SPEC.md`
- Daftar tugas aktif: `TASK.md` (saat ini berada di **Tahap 5 V2 — UI/UX Arsip Editorial**; seluruh task Tahap 5 selesai)
- Panduan menjalankan & backup: `README.md`

## Tech Stack & Arsitektur
- **Single origin:** Express melayani API (`/api/*`) sekaligus file statis `frontend/` di `http://localhost:3000`. Route `/api/*` yang tidak dikenal harus tetap mengembalikan `404` JSON.
- **Backend:** Node.js 22+ & Express.js (`backend/`), PostgreSQL via driver `pg` dengan SQL murni parameterized query (tanpa ORM).
- **Migrasi DB:** Dikelola oleh `node-pg-migrate` di `backend/migrations/` (`npm run migrate:create -- nama`). Jangan mengubah `init.sql` (hanya pointer ke baseline).
- **Skema:** Tetap ikuti **1 tabel (`vault_items`)** dengan kolom dan trigger yang dikelola lewat migrasi (termasuk `updated_at`, `favorite`, `archived`, `deleted_at`, `language`, `notes`, `search_vector`).
- **Frontend:** HTML, satu file `frontend/style.css`, dan Vanilla JavaScript **ES modules** (`"type": "module"`) di `frontend/js/*.js` **tanpa framework & tanpa bundler**.

## Perintah Verifikasi
- Test backend (memakai DB test terpisah `bookmark_vault_test`): `cd backend && npm test`
- Migrasi backend: `cd backend && npm run migrate:up` | `npm run migrate:down`
- Cek sintaks frontend: `cd frontend && npm run check` (setelah Task 4.3 ikut memeriksa `sw.js`)
- CI: `.github/workflows/ci.yml` menjalankan `backend-test` (PostgreSQL 16) dan `frontend-check`.

## Aturan Desain, UX & Aksesibilitas
- Bahasa UI, pesan error, toast, dan komunikasi: **Bahasa Indonesia**.
- Visual **Arsip Editorial**: kanvas kertas hangat, tinta gelap, aksen biru tinta yang hemat, pemisah halus, tanpa shadow tebal dan tanpa pill di semua tempat; **hindari desain generik (*AI slop*)**. Tipografi self-host (`frontend/fonts/`, precache SW): Instrument Sans (UI), Instrument Serif (brand/heading), JetBrains Mono (URL/kode).
- Wajib konsisten di **3 mode tema**: Ikuti sistem, Terang, dan Gelap (gunakan token CSS di `:root` dan `:root[data-theme="dark"]` pada `frontend/style.css`).
- Responsif di desktop dan **mobile 320px / 390px tanpa overflow horizontal**: layout sidebar filter vertikal di desktop/tablet (>600px), bottom nav 5 slot dengan tombol **Tambah** di tengah di mobile (≤600px), bottom sheet filter/menu aksi, serta motion yang menghormati `prefers-reduced-motion`.
- Utamakan keterbacaan snippet (tombol Copy selalu menyalin teks mentah) dan beri umpan balik jelas (loading, "Copied!", toast, error inline).
- Aksesibilitas: dialog memakai focus trap, `Escape`, klik backdrop, dan mengembalikan fokus ke pemicu; gunakan dialog kustom/konfirmasi inline (jangan `window.confirm`).

## Keamanan & Batasan Teknis
- **XSS-safe:** Render data user lewat `textContent`/node DOM, bukan `innerHTML` dengan string mentah.
- **SQL-safe:** Selalu gunakan parameterized query (`$1`, `$2`, ...); tangani error dengan respons JSON `{ "error": "..." }`.
- **URL & SSRF:** Validasi URL hanya `http`/`https`; jaga proteksi host lokal/IP privat di `backend/src/linkPreview.js`.
- **PWA (Tahap 4):** `/api/*` dan request cross-origin bersifat **network-only** (jangan pernah di-cache oleh service worker). Setiap menambah modul JS baru setelah Task 4.3, **wajib perbarui daftar precache dan versi cache di `frontend/sw.js`**.
- **Scope:** Jangan *overengineering*, jangan menambahkan auth, ORM, framework frontend, atau dependency baru tanpa diminta.

## Gaya Kerja & Pembelajaran
- Kerjakan **1 task saja** per sesi/prompt mengikuti urutan di `TASK.md` (jangan langsung menulis semua kode sekaligus).
- Setiap selesai mengerjakan task: jelaskan secara singkat alasan di balik kode dan **cara mengujinya** (beserta hasil verifikasi yang dijalankan), lalu tunggu konfirmasi sebelum lanjut ke task berikutnya.
- Jangan mengubah file laporan QA lama (mis. `QA-REPORT.md`, `QA-REPORT-V2.md`) kecuali diminta.
