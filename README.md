# Bookmark & Snippet Vault

Aplikasi web multi-user untuk menyimpan, mencari, dan mengelola bookmark serta potongan kode. V3 menambahkan akun dengan autentikasi, undangan pengguna, dan isolasi data per akun; fitur V3 sedang dikembangkan.

## Daftar isi

- [Demo](#demo)
- [Fitur](#fitur)
- [Akun dan autentikasi V3](#akun-dan-autentikasi-v3)
- [Teknologi](#teknologi)
- [Menjalankan secara lokal](#menjalankan-secara-lokal)
- [Migrasi database](#migrasi-database)
- [Pencarian penuh](#pencarian-penuh)
- [Memasang PWA & mode offline](#memasang-pwa--mode-offline)
- [Menambah bookmarklet](#menambah-bookmarklet)
- [Pintasan keyboard](#pintasan-keyboard)
- [Backup & impor JSON](#backup--impor-json)
- [Menjalankan test](#menjalankan-test)
- [Catatan keamanan](#catatan-keamanan)

## Demo

![Demo 30 detik Bookmark & Snippet Vault: pencarian penuh, tambah bookmark dengan preview link, snippet dan Copy, favorit, serta tema gelap](screenshots/demo/demo.gif)

[Lihat video kualitas penuh (MP4, 30 detik)](screenshots/demo/demo.mp4)

## Fitur

### Menyimpan & mengelola item

- Simpan bookmark dan snippet dengan tag, favorit, dan status arsip.
- Tampilan daftar **Aktif / Favorit / Arsip / Sampah** (sidebar vertikal di desktop, bottom nav di mobile) dengan state kosong berbeda per tampilan dan sinkronisasi URL (`?view=`).
- Aksi cepat tandai/hapus favorit dan arsipkan/kembalikan item langsung dari kartu (`PATCH /api/items/:id`) dengan toast dan status tombol yang jelas.
- **Sampah & hapus permanen:** hapus biasa memindahkan item ke Sampah (soft delete); item di Sampah dapat **Pulihkan** atau **Hapus permanen** dengan dialog konfirmasi khusus.
- **Catatan bookmark & bahasa snippet:** catatan multi-baris khusus bookmark (maks. 1000 karakter) dan bahasa snippet (maks. 30 karakter) yang tampil sebagai badge.
- **Manajemen tag:** dialog **Kelola tag** untuk ganti nama, merge ke tag yang sudah ada, dan melepas tag dari semua item dengan konfirmasi inline.
- **Sortir & paginasi:** Terbaru, Terlama, Judul A–Z, Terakhir diperbarui; halaman awal 20 item dengan tombol **Muat lebih banyak** dan status "Menampilkan X dari Y item".
- **Backup JSON:** ekspor seluruh data dan impor kembali dengan mode **Gabungkan** atau **Ganti semua**. Detail di [Backup & impor JSON](#backup--impor-json).

### Mencari & menyaring

- **Pencarian penuh:** full-text search PostgreSQL untuk multi-kata dan frasa, dengan fallback substring `ILIKE`. Sintaks dan detail teknis ada di bagian [Pencarian penuh](#pencarian-penuh).
- Filter tipe dan tag melalui toolbar yang tersinkron ke URL (`?q=`), digabung dengan filter tampilan, sortir, dan paginasi.

### Membaca & menyalin

- Tombol *Copy* sekali klik untuk snippet dan tombol buka link untuk bookmark.
- **Syntax highlight snippet:** highlighter ringan tanpa dependency untuk JavaScript, TypeScript, JSON, HTML, CSS, SQL, Python, Bash, dan fallback teks polos; tombol Copy tetap menyalin kode mentah.
- **Preview bookmark:** chip platform sumber, thumbnail video rasio 16:9 (YouTube/Vimeo/Dailymotion), dan fallback panel platform.
- Judul bookmark terisi otomatis dari metadata link tanpa menimpa ketikan manual; mode edit menyediakan aksi **Ambil judul**.

### Tampilan, tema & aksesibilitas

- **Desain Arsip Editorial:** kanvas kertas hangat, tinta gelap, aksen biru tinta yang hemat, pemisah halus, tanpa shadow tebal dan tanpa pill di semua tempat.
- **Tipografi self-host:** **Instrument Sans** (UI/body), **Instrument Serif** (brand & heading), dan **JetBrains Mono** (URL/kode) disimpan lokal sebagai WOFF2 di `frontend/fonts/`, tanpa request ke Google Fonts, dan tetap sama saat offline.
- **Palet editorial:** kanvas kertas hangat `#f4efe6`, permukaan `#fbf8f2`, tinta gelap `#201d18`, aksen biru tinta `#234e70`; mode gelap memakai charcoal hangat `#151412` / `#1d1b18` dengan teks `#ede7db` dan aksen `#9cbfd8`.
- **Tema:** tiga pilihan (Ikuti sistem / Terang / Gelap) tersimpan di `localStorage` tanpa flash saat halaman dimuat.
- **Layout responsif:** desktop & tablet memakai sidebar filter di kiri (navigasi Aktif/Favorit/Arsip/Sampah + Tipe/Tag/Urutkan) dan area daftar di kanan. Mobile ≤600px memakai **bottom nav 5 slot** (Aktif · Favorit · **Tambah** di tengah · Arsip · Sampah), tombol **Filter** yang membuka bottom sheet, serta menu aksi kartu tiga titik (Edit/Hapus/Pulihkan/Hapus permanen). Tanpa overflow horizontal di lebar 320/390px.
- **Kartu editorial:** baris datar dengan pemisah halus, meta tenang, URL monospace, tag `#tag`, catatan dengan aturan kiri tipis, blok kode bertoken warna, dan aksi utama yang jelas.
- **Form & dialog:** penghitung karakter live untuk Judul/Catatan/Bahasa, penanda "Opsional", petunjuk field, dialog bergaya kertas dengan heading serif, input nyaman di mobile (16px, anti-zoom iOS), dan perilaku aman saat keyboard virtual muncul.
- **Interaksi aman:** modal tambah/edit, dialog hapus kustom, toast terpusat, dirty guard saat form belum disimpan, dan fokus yang aksesibel.
- **Motion tenang:** token durasi 110/170/240ms, animasi hanya `transform`/`opacity`, micro-interaction tombol Copy/bottom nav/toast, serta dukungan penuh `prefers-reduced-motion`.
- **Aksesibilitas:** skip link ke konten utama, focus ring konsisten, target sentuh ≥44px, dialog dengan focus trap/Escape/klik backdrop, dan pengembalian fokus ke pemicu.

### PWA & mode offline

- **PWA installable & mode offline:** manifest, ikon, tombol **Pasang aplikasi**, dan service worker yang meng-cache shell aplikasi.
- **Banner offline & pembaruan:** banner saat koneksi putus dan banner **Muat ulang** saat versi service worker baru tersedia.
- Panduan pemasangan, detail cache, dan batasan offline ada di bagian [Memasang PWA & mode offline](#memasang-pwa--mode-offline).

### Bookmarklet & pintasan keyboard

- **Bookmarklet simpan cepat:** tautan yang bisa di-drag atau kode untuk disalin, membuka Vault dengan form tambah terisi URL dan judul halaman. Cara pakai ada di [Menambah bookmarklet](#menambah-bookmarklet).
- **Pintasan keyboard:** `/`, `n`, `1`–`4`, `b`, dan `?` beserta dialog bantuan. Daftar lengkap ada di [Pintasan keyboard](#pintasan-keyboard).

## Akun dan autentikasi V3

V3 menjadikan Vault aplikasi online multi-user. Pendaftaran menggunakan undangan admin; akun dilindungi password Argon2id, verifikasi email, dan sesi cookie aman. Setiap pengguna hanya dapat melihat dan mengelola item miliknya sendiri, sementara admin dapat mengelola undangan. Fitur ini sedang dikerjakan dan belum seluruhnya tersedia.

### API v2

API mendukung filter favorit/arsip, sortir, paginasi (`X-Total-Count`), manajemen tag, soft delete/trash, restore, hapus permanen, dan backup JSON.

Spesifikasi lengkap skema dan endpoint ada di [`SPEC.md`](SPEC.md).

## Teknologi

| Backend | Frontend |
| :--- | :--- |
| [![Node.js](https://img.shields.io/badge/Node.js-runtime-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/) [![Express](https://img.shields.io/badge/Express.js-framework-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/) [![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/) | [![HTML5](https://img.shields.io/badge/HTML5-markup-E34F26?style=flat-square&logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/HTML) [![CSS3](https://img.shields.io/badge/CSS3-styling-1572B6?style=flat-square&logo=css3&logoColor=white)](https://developer.mozilla.org/docs/Web/CSS) [![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-frontend-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript) |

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

2. Buat file `backend/.env` dari contoh yang tersedia (masih dari direktori utama):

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

3. Masuk ke folder `backend`, install dependency, jalankan migrasi database, lalu nyalakan server:

   ```bash
   cd backend
   npm install
   npm run migrate:up
   node src/server.js
   ```

   Buka `http://localhost:3000`. Backend melayani API (`/api`) sekaligus file frontend dari satu origin. Periksa dengan `curl http://localhost:3000/api/health`.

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
- `003_catatan_bookmark` — menambahkan kolom `notes` untuk catatan bookmark.
- `004_pencarian_penuh` — menambahkan kolom `search_vector` (`tsvector`), trigger pengisian otomatis dari judul/isi/tag, backfill data lama, dan index GIN untuk pencarian penuh.

```bash
cd backend
npm run migrate:up                      # jalankan migrasi yang belum diterapkan
npm run migrate:down                    # batalkan migrasi terakhir
npm run migrate:create -- nama_migrasi  # buat file migrasi baru
```

## Pencarian penuh

Kolom pencarian di toolbar mengirim query ke `GET /api/items?search=...`:

- **Multi-kata** — kata-kata dicari lintas judul, isi/kode, dan tag; urutan bebas. Contoh: `performa explain` menemukan snippet yang judulnya memuat "performa" dan isinya memuat "explain".
- **Frasa** — bungkus dengan tanda kutip untuk urutan kata yang persis, mis. `"full text search"`.
- **Negasi** — awali kata dengan `-` untuk mengecualikan, mis. `express -legacy`.
- **Substring lama** — pencarian parsial seperti `xpres` atau potongan URL/tag tetap cocok lewat fallback `ILIKE`.
- **Karakter khusus aman** — input seperti `"`, `-`, `:`, `'`, atau frasa tidak tertutup tidak membuat server error.
- Query kosong diabaikan. Pencarian digabung dengan filter tampilan/tipe/tag, sortir, dan paginasi, serta tersinkron ke URL `?q=`.

## Memasang PWA & mode offline

Aplikasi dapat dipasang sebagai PWA di browser berbasis Chromium (Chrome/Edge) saat dijalankan dari `http://localhost:3000` (localhost dianggap secure context) atau origin HTTPS.

1. Jalankan backend dan buka `http://localhost:3000` minimal sekali agar service worker selesai terdaftar.
2. Klik tombol **Pasang** di header saat muncul, atau gunakan ikon install di bilah alamat browser. Jika browser tidak mendukung `beforeinstallprompt` atau aplikasi sudah berjalan dalam mode standalone, tombol disembunyikan.
3. Setelah terpasang, aplikasi dapat dibuka dari jendela standalone. Service worker meng-cache shell (`/`, `/index.html`, `style.css`, manifest, ikon, font WOFF2 di `/fonts/`, dan seluruh modul `js/*.js`), sehingga tampilan dan tipografi tetap terbuka saat offline dan banner **Anda sedang offline** muncul.
4. Saat koneksi kembali, banner offline hilang dan data dapat dimuat ulang lewat tombol **Coba lagi**. Jika tersedia versi service worker baru, banner **Versi baru aplikasi tersedia** muncul dengan tombol **Muat ulang** untuk mengaktifkan pembaruan dan membersihkan cache lama.

**Batasan offline:** data TIDAK disimpan atau di-cache oleh service worker. Semua request `/api/*` bersifat network-only (dan request cross-origin tidak di-intercept), jadi saat offline daftar item gagal dimuat dengan state error, pencarian tidak berfungsi, dan tidak ada penyimpanan/perubahan offline. Koneksi ke backend dan PostgreSQL tetap diperlukan untuk membaca atau menulis data.

## Menambah bookmarklet

1. Buka aplikasi Vault, lalu klik tombol **Bookmarklet** di header atau tekan shortcut `b`.
2. Di dialog yang muncul, seret tautan **Simpan ke Vault** ke bilah bookmark browser. Alternatifnya, klik **Salin kode** lalu buat bookmark baru dan tempel kode tersebut sebagai URL (pastikan browser mengizinkan URL `javascript:`).
3. Saat berada di halaman web yang ingin disimpan, klik bookmarklet tersebut. Vault akan membuka tab baru dengan dialog **Tambah item** bertipe bookmark yang sudah terisi URL dan judul halaman.
4. Judul dari bookmarklet dianggap manual sehingga tidak ditimpa autofill; judulnya tetap bisa diedit. Parameter `add`, `url`, dan `title` langsung dibersihkan dari URL setelah diproses, tanpa menghapus filter lain atau hash. URL selain `http`/`https` diabaikan dengan aman.
5. Kode bookmarklet mengikuti origin aplikasi saat dialog dibuka. Jika alamat/port Vault berubah, buka dialog bookmarklet lagi untuk menyalin kode terbaru. Pastikan popup blocker tidak memblokir tab baru.

## Pintasan keyboard

Shortcut global aktif saat fokus tidak berada di kolom input/textarea/select/contenteditable, tidak ada dialog terbuka, tanpa modifier Ctrl/Meta/Alt, dan bukan key repeat/IME. Tekan `?` atau klik tombol keyboard di toolbar untuk membuka dialog bantuan.

| Tombol | Aksi |
| :--- | :--- |
| `/` | Fokus ke kolom pencarian |
| `n` | Tambah item baru |
| `1` | Tampilan **Aktif** |
| `2` | Tampilan **Favorit** |
| `3` | Tampilan **Arsip** |
| `4` | Tampilan **Sampah** |
| `b` | Buka dialog bookmarklet |
| `?` | Buka dialog bantuan pintasan |
| `Ctrl`/`⌘` + `Enter` | Simpan item saat berada di form tambah/edit |

Perpindahan tampilan lewat angka juga memperbarui URL dan mereset paginasi ke halaman pertama.

## Backup & impor JSON

Semua data (termasuk item arsip dan sampah) dapat dicadangkan lewat tombol **Ekspor** di header. Browser mengunduh file `vault-backup-YYYYMMDD.json` berformat:

```json
{
  "version": 1,
  "exportedAt": "2026-12-27T00:00:00.000Z",
  "items": []
}
```

Untuk memulihkan data, klik **Impor**, pilih file hasil ekspor, lalu pilih mode:

- **Gabungkan (`merge`)** — menambahkan semua item dari file tanpa menghapus data lama dan tanpa dedupe. Cocok untuk menggabungkan cadangan dari perangkat/lama.
- **Ganti semua (`replace`)** — menghapus seluruh data lama lebih dulu lalu memasukkan isi backup dalam satu transaksi. Ada peringatan di dialog karena tindakan ini tidak dapat dibatalkan.

Validasi seluruh item dilakukan sebelum perubahan disimpan; file bukan JSON, format salah, atau item invalid menampilkan error di dialog tanpa mengubah database. Setelah sukses, daftar item dan metadata tag otomatis dimuat ulang.

Ekspor juga bisa diambil langsung lewat API:

```bash
curl -s http://localhost:3000/api/backup/export -o vault-backup.json
```

Endpoint impor `POST /api/backup/import` menerima body `{ "mode": "merge" | "replace", "items": [...] }`. Dialog **Impor** di aplikasi otomatis membungkus daftar `items` dari file ekspor dengan `mode` yang dipilih; jika memanggil API langsung, kirim `items` beserta `mode` tersebut.

## Menjalankan test

Test backend memakai database terpisah `bookmark_vault_test` (tidak menyentuh database utama):

```bash
cd backend
npm test
```

Jika database test belum ada, script akan membuatnya lalu menjalankan migrasi secara otomatis; nama database dapat diubah lewat environment variable `TEST_PGDATABASE`. Pastikan user PostgreSQL yang dipakai punya izin membuat database (user `postgres` default memilikinya).

Test memakai `node:test` + `supertest` dan mencakup:

- CRUD dan validasi, field baru, catatan bookmark, bahasa snippet, serta `PATCH` parsial.
- Filter, sortir, paginasi, trash/restore/hapus permanen, endpoint tag, dan export/import backup JSON.
- Pencarian penuh FTS + fallback `ILIKE`: skema `search_vector`, trigger, index GIN, multi-kata, frasa, substring, karakter khusus, negasi, dan kombinasi filter/paginasi.
- Aset statis PWA: manifest, ikon, font self-host WOFF2, dan header service worker.
- Validasi dan parser `link-preview` tanpa jaringan.

Workflow CI tersedia di `.github/workflows/ci.yml` dengan service PostgreSQL 16.

Untuk memeriksa sintaks service worker dan seluruh modul frontend:

```bash
cd frontend
npm run check
```

Laporan QA tersedia per tahap:

| Tahap | Laporan | Screenshot |
| :--- | :--- | :--- |
| 5 | [`QA-REPORT-V4.md`](QA-REPORT-V4.md) | `screenshots/qa-v4/` |
| 4 | [`QA-REPORT-V3.md`](QA-REPORT-V3.md) | - |
| 3 | [`QA-REPORT-V2.md`](QA-REPORT-V2.md) | - |
| Awal | [`QA-REPORT.md`](QA-REPORT.md) | - |

## Catatan keamanan

V3 sedang menambahkan autentikasi dan isolasi data antar-pengguna. Jangan anggap deployment siap produksi sampai hardening keamanan dan panduan deployment V3 selesai.
