# Bookmark & Snippet Vault

Aplikasi web lokal (single-user) untuk menyimpan, mencari, dan mengelola bookmark serta potongan kode.

## Screenshot

<img width="1918" height="943" alt="image" src="https://github.com/user-attachments/assets/9f5edb0a-f0c2-450f-adf1-2751fddb6f91" />

## Fitur

- Simpan bookmark dan snippet dengan tag, bahasa snippet, favorit, dan status arsip (fondasi API v2).
- Cari berdasarkan judul/isi/tag, filter tipe/tag, dengan toolbar filter yang tersinkron ke URL.
- Tombol *Copy* sekali klik untuk snippet dan tombol buka link untuk bookmark.
- Preview bookmark: chip platform sumber, thumbnail video rasio 16:9 (YouTube/Vimeo/Dailymotion), dan fallback panel platform.
- Judul bookmark terisi otomatis dari metadata link (tanpa menimpa ketikan manual; mode edit menyediakan aksi **Ambil judul**).
- Modal tambah/edit, dialog hapus kustom, toast terpusat, dirty guard saat form belum disimpan, dan fokus yang aksesibel.
- Tema **Ikuti sistem / Terang / Gelap** tersimpan di `localStorage` tanpa flash saat halaman dimuat.
- API v2 mendukung filter favorit/arsip, sortir, paginasi (`X-Total-Count`), manajemen tag, soft delete/trash, restore, dan hapus permanen.

Spesifikasi lengkap skema dan endpoint ada di [`SPEC.md`](SPEC.md).

## Teknologi

**Backend**

[![Node.js](https://img.shields.io/badge/Node.js-runtime-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-framework-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**Frontend**

[![HTML5](https://img.shields.io/badge/HTML5-markup-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-styling-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/docs/Web/CSS)
[![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-frontend-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)

## Menjalankan secara lokal

**Persyaratan:** Node.js 22+, npm, dan Docker (untuk PostgreSQL). Python 3 opsional untuk mode pengembangan frontend terpisah.

1. Dari direktori utama proyek, jalankan PostgreSQL:

   ```bash
   docker run --name postgres-dev \
     -e POSTGRES_PASSWORD=postgres \
     -e POSTGRES_DB=bookmark_vault \
     -p 5432:5432 \
     -d postgres
   ```

2. Buat file `backend/.env` dari contoh yang tersedia:

   ```bash
   cp backend/.env.example backend/.env
   ```

   Isi default `backend/.env.example`:

   ```dotenv
   PORT=3000
   PGHOST=localhost
   PGPORT=5432
   PGDATABASE=bookmark_vault
   PGUSER=postgres
   PGPASSWORD=postgres
   ```

   `PGHOST`, `PGDATABASE`, dan `PGUSER` wajib diisi. `PORT` (default `3000`) dan `PGPORT` (default `5432`) harus berupa angka bulat 1–65535. Jika konfigurasi tidak valid, server langsung berhenti dengan pesan error yang jelas.

3. Install dependency dan jalankan migrasi database:

   ```bash
   cd backend
   npm install
   npm run migrate:up
   ```

4. Jalankan backend, lalu buka `http://localhost:3000`:

   ```bash
   node src/server.js
   ```

   Backend melayani API (`/api`) sekaligus file frontend dari satu origin. Periksa dengan `curl http://localhost:3000/api/health`.

   Untuk mode pengembangan terpisah, frontend masih bisa dijalankan dengan `cd frontend && python3 -m http.server 4173`. Set `CORS_ORIGIN=http://localhost:4173` di `backend/.env` (bisa beberapa origin dipisah koma), lalu buka `http://localhost:4173`.

### Alternatif: Docker Compose

Dari direktori utama proyek, jalankan seluruh aplikasi (PostgreSQL + backend + frontend) dengan satu perintah:

```bash
docker compose up --build
```

Lalu buka `http://localhost:3000`. Service `backend` menunggu PostgreSQL sehat, menjalankan migrasi database secara otomatis, lalu menyalakan server. Data PostgreSQL disimpan di volume `db_data`.

Hentikan dengan `Ctrl+C` atau `docker compose down`. Untuk menghapus volume database juga, jalankan `docker compose down -v`.

Nilai default Compose dapat diubah lewat environment variable `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, dan `BACKEND_PORT` (port host backend, default `3000`). Contoh: `POSTGRES_PASSWORD=rahasia docker compose up --build`. Port host PostgreSQL tidak dipublikasikan karena backend mengakses `db:5432` melalui jaringan internal Compose.

## Migrasi database

Skema database dikelola dengan `node-pg-migrate` di folder `backend/migrations/`. File `init.sql` di root hanya penunjuk ke migrasi baseline `001_baseline`.

- `001_baseline` — membuat tabel `vault_items` secara idempoten (`IF NOT EXISTS`) agar aman untuk DB lama maupun baru.
- `002_skema_baru` — menambahkan `updated_at` + trigger, `favorite`, `archived`, `deleted_at` (soft delete), `language`, index GIN `tags`, dan index `(deleted_at, created_at DESC)`.

```bash
cd backend
npm run migrate:up                      # jalankan migrasi yang belum diterapkan
npm run migrate:down                    # batalkan migrasi terakhir
npm run migrate:create -- nama_migrasi  # buat file migrasi baru
```

## Menjalankan test

```bash
cd backend
npm test
```

Script test memakai database terpisah `bookmark_vault_test` (tidak menyentuh database utama). Jika database test belum ada, script akan membuatnya lalu menjalankan migrasi secara otomatis; nama database dapat diubah lewat environment variable `TEST_PGDATABASE`. Pastikan user PostgreSQL yang dipakai punya izin membuat database (user `postgres` default memilikinya).

Test memakai `node:test` + `supertest` dan mencakup CRUD/validasi, field baru, filter/sort/paginasi, trash/restore/hapus permanen, endpoint tag, serta validasi dan parser `link-preview` tanpa jaringan. Workflow CI tersedia di `.github/workflows/ci.yml` dengan service PostgreSQL 16.

> Aplikasi ini untuk penggunaan lokal satu pengguna dan tidak memiliki autentikasi. Jangan paparkan ke internet; kredensial di atas hanya untuk development lokal.
