# Laporan QA V2 — Tahap 3 (Fitur Produktivitas)

Tanggal pengujian: 27 Desember 2026
Cakupan: Task 3.16 — QA menyeluruh & dokumentasi Tahap 3

## Ringkasan

QA menyeluruh Tahap 3 selesai dengan hasil **PASS**. Seluruh fitur produktivitas V2, regresi alur v1, tema, mobile, backup/import, dan pemeriksaan route backend lulus tanpa temuan bug yang menghalangi rilis.

- **Backend test (`npm test`): 49/49 test PASS, 11 suite, 0 fail**
- **Frontend check (`npm run check`): PASS** — sintaks 18 modul JavaScript valid
- **Live E2E Express + PostgreSQL + Playwright: 24/24 skenario PASS**
- **Error JavaScript selama E2E: 0 `pageerror`, 0 `console.error`**
- **Overflow horizontal mobile 390px & 320px: tidak ditemukan**
- **Dokumentasi Tahap 3 diperbarui:** `SPEC.md`, `README.md`, `TASK.md`, `QA-REPORT-V2.md`

## Lingkungan Pengujian

| Komponen | Detail |
| --- | --- |
| OS | Linux |
| Node.js | v22.23.5 |
| Backend | Express 5.3.0, berjalan di `http://localhost:3100` |
| Database | PostgreSQL via Docker (`postgres-dev`), database QA terisolasi `bookmark_vault_qa316` dengan migrasi `001`–`003` |
| Frontend | HTML/CSS/Vanilla JS ES module, disajikan Express dari origin yang sama |
| Browser otomasi | Playwright 1.66.1, Chromium headless |
| Viewport | Desktop 1440×1000, mobile 390×844, mobile 320×700 |

Catatan metode: live E2E memakai server Express dan database PostgreSQL nyata tanpa intersepsi API aplikasi. Satu-satunya mock adalah `GET /api/link-preview` untuk alur autofill judul agar deterministik tanpa akses internet; route backend `/api/link-preview` tetap diuji langsung untuk validasi error JSON. Database QA di-reset sebelum skenario dan seluruh item uji dibuat ulang melalui UI/API nyata.

## 1. Hasil Live E2E (Express + Playwright)

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Favorit | Toggle favorit via tombol kartu (`PATCH`), toast, `aria-pressed`/label, persist setelah reload, view **Favorit**, unfavorite hingga empty state, fokus kembali ke heading | PASS |
| Arsip | Arsipkan snippet, item hilang dari Aktif, muncul di view **Arsip** dengan tombol "Kembalikan dari arsip", kembalikan ke Aktif, toast sukses | PASS |
| Sampah/restore/permanent | Dialog hapus biasa ("Pindahkan ke sampah?", hint, Escape/Batal), item masuk view **Sampah** tanpa aksi Edit/Favorit/Arsip, **Pulihkan** kembali ke Aktif, dialog hapus permanen ("Hapus permanen item?", hint tidak dapat dibatalkan), item hilang total dan `GET /api/items/:id` → 404 | PASS |
| Sort | Deep link `?tag=qa-pagination&sort=title`, urutan A–Z nyata, chip filter "Urutan: Judul A–Z", opsi Terlama/Terbaru/Terakhir diperbarui mengirim query dan mengubah urutan dari data nyata, sinkron URL | PASS |
| Pagination | 23 item fixture; awal 20 kartu, status "Menampilkan 20 dari 23 item", tombol **Muat lebih banyak** mengirim `limit=20&offset=20`, menjadi 23/23, tombol tersembunyi, ganti sort mereset ke halaman pertama | PASS |
| Catatan & bahasa | Bookmark dengan catatan multi-baris berisi HTML tampil sebagai teks aman (`textContent`, `white-space: pre-wrap`, tanpa elemen `<b>`), edit menampilkan ulang catatan, dirty guard mendeteksi perubahan, token `notes` tersimpan via API; snippet menampilkan field bahasa + datalist, badge bahasa, nilai tersimpan via API, toggle tipe menyembunyikan field dengan benar | PASS |
| Highlight | Snippet JavaScript ter-highlight (`tok-keyword`, `tok-string`), kode berisi `<script>alert(1)</script>` tampil sebagai teks tanpa eksekusi, collapse/expand 13 baris berfungsi, tombol **Copy** menyalin konten mentah persis + feedback "Tersalin"; snippet SQL menghasilkan token keyword; bahasa tidak dikenal fallback teks polos aman | PASS |
| Manajemen tag | Buka dialog dari footer popover, daftar tag + jumlah, validasi rename kosong & mengandung koma (inline error), rename tag aktif mengubah chip/URL/daftar, merge `#frontend` → `#js` tanpa duplikat + toast, hapus tag `#js` dengan konfirmasi inline + toast, metadata `GET /api/tags` sesuai | PASS |
| Export/import | Tombol **Ekspor** mengunduh `vault-backup-YYYYMMDD.json` (`version: 1`, `exportedAt`, `items` urut `id ASC`, kolom lengkap termasuk `notes`/`language`); file bukan JSON & format salah menampilkan error inline tanpa mengubah data; peringatan mode replace & Escape reset; mode **Gabungkan** menambah item + toast jumlah + fokus heading; mode **Ganti semua** memulihkan isi ekspor dan menghapus item hasil merge | PASS |
| Tema terang/gelap | Menu tema dapat ditutup dengan Escape dan fokus kembali; pilihan Terang/Gelap mengubah `data-theme`, `data-theme-preference`, `#theme-color-meta`, `localStorage['vault-theme']`; pilihan bertahan setelah reload; warna latar terang dan gelap berbeda | PASS |
| Mobile 390/320 | 390×844 tema terang dan 320×700 tema gelap: daftar utama, popover tag, modal tambah, dialog kelola tag, dialog impor, dan dialog hapus tidak menyebabkan overflow horizontal; tema gelap aktif di 320px | PASS |
| Regresi alur v1 | State kosong awal, validasi form (judul & URL wajib + fokus field pertama), judul manual tidak tertimpa respons autofill yang masih berjalan, autofill judul dari link-preview, tambah bookmark + tag dedupe case-insensitive, tambah snippet, edit item, dirty guard ("Lanjut mengedit"/"Buang perubahan"), link buka bookmark (`target="_blank"`, `rel="noopener noreferrer"`), tag filter & sinkron URL, fokus heading setelah simpan/hapus | PASS |
| Route backend nyata | `GET /api/health` → 200 JSON; `/api/tidak-ada` → 404 JSON; `/app.js` lama → 404 JSON; `/js/main.js` → 200 JavaScript; JSON rusak → 400 JSON; `limit=abc` → 400; `/api/link-preview` tanpa parameter → 400; URL lokal `127.0.0.1` → 400 `URL is not allowed.` | PASS |
| Error JavaScript | Koleksi `pageerror` dan `console.error` selama seluruh skenario | 0 error |

Total skenario live E2E: **24/24 PASS**.

## 2. Backend Test (`cd backend && npm test`)

Perintah: `npm test` (membuat/memastikan database test `bookmark_vault_test` dan menjalankan migrasi `001`–`003`).

Hasil: **49 test PASS, 11 suite, 0 fail, 0 skipped**.

| File/Suite | Jumlah test | Cakupan | Hasil |
| --- | --- | --- | --- |
| `backup.test.js` | 5 | Export lengkap, import replace, merge tanpa dedupe, payload invalid tidak mengubah DB, mode invalid `400` | PASS |
| `items.test.js` (CRUD, field baru, filter/sort/paginasi) | 14 | Validasi/CRUD lama, `favorite`/`archived`/`language`, filter, sort `newest/oldest/title/updated`, `limit`/`offset` + `X-Total-Count` | PASS |
| `linkPreview.test.js` | 12 | Normalisasi URL, blokir lokal/privat/kredensial, parser metadata, provider video, route error tanpa jaringan | PASS |
| `notes.test.js` | 5 | POST/PUT `notes`, trim/normalisasi, batas 1000 karakter, tipe invalid | PASS |
| `patch-item.test.js` | 5 | PATCH satu/beberapa field, field kosong/tak dikenal `400`, `404`, `updated_at` via trigger | PASS |
| `tags.test.js` | 4 | Daftar tag + count, rename/merge, validasi nama baru, hapus tag dari semua item | PASS |
| `trash.test.js` | 4 | Soft delete + `trashed=true`, restore, hapus permanen, validasi parameter | PASS |

## 3. Frontend Check (`cd frontend && npm run check`)

Perintah: `node --check js/*.js`.

Hasil: **PASS (exit code 0)** untuk 18 modul: `api.js`, `backup.js`, `delete-dialog.js`, `dialogs.js`, `dom.js`, `filters.js`, `highlight.js`, `item-form.js`, `items.js`, `main.js`, `preview.js`, `state.js`, `tag-manager.js`, `tags.js`, `theme.js`, `title-autofill.js`, `ui.js`, `utils.js`.

## 4. Dokumentasi yang Diperbarui

| File | Perubahan |
| --- | --- |
| `SPEC.md` | Kolom `notes` + migrasi `003_catatan_bookmark`, `PATCH /api/items/:id`, `/api/backup/export` & `/api/backup/import`, perilaku soft delete vs hapus permanen, ringkasan fitur frontend Tahap 3, cakupan test & struktur folder |
| `README.md` | Ringkasan fitur Tahap 3, panduan backup/import JSON (`merge`/`replace`, format file), migrasi `003`, cakupan test & `npm run check` |
| `TASK.md` | Task 3.16 (dan seluruh Task Tahap 3) ditandai selesai setelah pengujian lulus |
| `QA-REPORT-V2.md` | Laporan QA menyeluruh Tahap 3 ini |

## 5. Catatan & Rekomendasi

1. Tidak ada bug fungsional, visual, atau error JavaScript yang ditemukan pada cakupan pengujian Tahap 3.
2. Pengujian fetch metadata link publik nyata dari internet tidak dilakukan di lingkungan ini; alur autofill diuji dengan respons `link-preview` terkontrol, sedangkan validasi dan parser backend diuji tanpa jaringan. Disarankan mengulang smoke test metadata publik di lingkungan dengan akses DNS/internet.
3. Backup JSON sudah mencakup item arsip dan sampah; mode `replace` bersifat destruktif dan sudah dilengkapi peringatan di UI.
