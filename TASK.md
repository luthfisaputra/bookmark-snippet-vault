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
