# Laporan QA V3 — Tahap 4 (PWA, Bookmarklet, Shortcut, Pencarian Penuh)

Tanggal pengujian: 29 Desember 2026
Cakupan: Task 4.7 — QA menyeluruh & dokumentasi Tahap 4

## Ringkasan

QA menyeluruh Tahap 4 selesai dengan hasil **PASS**. Pencarian penuh PostgreSQL, manifest/PWA installable, offline shell beserta error API, banner pembaruan, tombol pasang, bookmarklet, seluruh shortcut keyboard, tema, mobile, dan regresi alur v1–v3 lulus tanpa error JavaScript.

- **Backend test (`npm test`): 62/62 test PASS, 13 suite, 0 fail**
- **Frontend check (`npm run check`): PASS (exit code 0)** — sintaks `sw.js` dan 21 modul `js/*.js` valid
- **Live E2E Express + PostgreSQL + Playwright: 83/83 pemeriksaan PASS**
- **Error JavaScript selama E2E: 0 `pageerror`, 0 `console.error` tak terduga** (2 error jaringan `ERR_INTERNET_DISCONNECTED` memang diharapkan saat simulasi offline)
- **Overflow horizontal mobile 390px & 320px: tidak ditemukan**
- **Dokumentasi Tahap 4 diperbarui:** `SPEC.md`, `README.md`, `TASK.md`, `QA-REPORT-V3.md` (`QA-REPORT-V2.md` tidak diubah)

## Lingkungan Pengujian

| Komponen | Detail |
| --- | --- |
| OS | Linux (Ubuntu 26.04) |
| Node.js | v26.15.1 |
| Backend | Express 5.3.0, berjalan di `http://localhost:3100` |
| Database | PostgreSQL via Docker (`postgres-dev`), database QA terisolasi `bookmark_vault_qa47` dengan migrasi `001`–`004` |
| Frontend | HTML/CSS/Vanilla JS ES module, disajikan Express dari origin yang sama |
| Browser otomasi | Playwright + Chromium 161 headless |
| Viewport | Desktop 1440×1000, mobile 390×844, mobile 320×700 |

Catatan metode: live E2E memakai server Express dan database PostgreSQL nyata tanpa intersepsi API aplikasi utama. Satu-satunya mock adalah `GET /api/link-preview` (mengembalikan metadata deterministik) agar alur autofill/preview tidak bergantung jaringan eksternal; route backend `link-preview` tetap diuji langsung di `npm test`. Bookmarklet diuji dari halaman eksternal nyata pada origin berbeda (`http://127.0.0.1:4173/page.html`). Skenario banner pembaruan memakai perubahan versi service worker nyata (`CACHE_VERSION` `v2` → `v3-qa`) yang langsung dikembalikan ke `v2` setelah pengujian. Database QA di-reset sebelum skenario dan data uji dibuat ulang melalui API/UI nyata.

## 1. Hasil Live E2E (Express + Playwright)

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Pencarian penuh (UI) | Multi-kata `performa explain` lintas judul/isi/tag, frasa `"full text search"`, fallback substring `xpres`, karakter khusus `" - : '` aman tanpa error, sinkronisasi URL `?q=` | PASS |
| Manifest & install | `link rel="manifest"`, respons `200 application/manifest+json`, manifest lengkap (name, short_name, lang, start_url, scope, display standalone, ikon 192/512 `any` dan 512 `maskable`), seluruh ikon termuat `200`, browser membaca manifest tanpa error via CDP | PASS |
| Service worker & cache | SW terdaftar dan mengontrol halaman; cache `vault-shell-v2` memuat shell, ikon, dan seluruh modul termasuk `pwa.js`, `bookmarklet.js`, `shortcuts.js`; tidak ada `/api/*` atau `/sw.js` di cache shell | PASS |
| Offline shell + error API | Mode offline + reload: shell tetap tampil dari cache, banner offline muncul, `GET /api/*` gagal dan menampilkan state **Gagal memuat item** + tombol **Coba lagi** tanpa data basi (0 kartu), cache `/api/items` tidak ada; online kembali → banner hilang, **Coba lagi** memuat data normal | PASS |
| Banner pembaruan | SW versi baru (`v3-qa`) menunggu → banner "Versi baru aplikasi tersedia." + tombol **Muat ulang** muncul; klik tombol mengaktifkan SW baru, reload sekali, cache `vault-shell-v3-qa` aktif dan cache `vault-shell-v2` lama terhapus; banner tersembunyi setelah reload | PASS |
| Tombol Pasang | Tersembunyi default; `beforeinstallprompt` di-`preventDefault` dan menampilkan `#install-app`; klik memanggil `prompt()` lalu tombol tersembunyi; event `appinstalled` menyembunyikan tombol dan menampilkan toast "Aplikasi berhasil dipasang." | PASS |
| Bookmarklet dialog | Tombol/shortcut membuka dialog, kode diawali `javascript:` memakai origin aktif dengan parameter `add=1&url=...&title=...`, tautan `draggable="true"`, tombol salin menyalin kode ke clipboard, Escape/backdrop/focus trap mengembalikan fokus ke pembuka | PASS |
| Bookmarklet dari halaman eksternal | Bookmarklet dijalankan dari halaman `http://127.0.0.1:4173/page.html`: tab Vault terbuka, dialog tambah mode bookmark terisi URL halaman eksternal dan judul "Halaman Eksternal QA"; parameter `add/url/title` langsung dibersihkan; judul prefill tidak ditimpa respons autofill (judul dianggap manual); dirty guard mendeteksi perubahan judul setelah prefill; simpan berhasil; refresh tidak membuka dialog lagi | PASS |
| Pembersihan parameter bookmarklet | Parameter dibersihkan dengan `history.replaceState` sambil mempertahankan filter lain (`sort=title`) dan hash `#bagian`; URL tidak aman `javascript:alert(1)` diabaikan tanpa membuka dialog | PASS |
| Shortcut keyboard | `/` fokus pencarian; `n` buka tambah; `2`/`3`/`4`/`1` pindah tampilan & URL sesuai; `b` buka bookmarklet; `?` buka dialog bantuan (8 shortcut + tombol toolbar); shortcut tidak aktif saat mengetik di input maupun saat dialog terbuka; Escape menutup dialog dan mengembalikan fokus; pindah view lewat angka mereset paginasi | PASS |
| Tema terang/gelap | Menu tema bisa ditutup dengan Escape dan fokus kembali; pilihan Gelap/Terang mengubah `data-theme`, `data-theme-preference`, `#theme-color-meta`, `localStorage['vault-theme']`, warna latar berbeda; pilihan gelap bertahan setelah reload | PASS |
| Mobile 390/320 | 390×844 terang dan 320×700 gelap: daftar utama, modal tambah, dialog bookmarklet, dan dialog shortcut tidak menyebabkan overflow horizontal; tema gelap aktif di 320px | PASS |
| Regresi v1–v3 | State awal, tambah bookmark dengan catatan multi-baris berisi HTML tampil sebagai teks aman (`textContent`, `white-space: pre-wrap`), link buka bookmark `target="_blank"` + `rel="noopener noreferrer"`, autofill tidak menimpa judul manual; tambah snippet dengan bahasa + syntax highlight aman (tanpa eksekusi `<script>`), tombol Copy menyalin teks mentah; edit item + dirty guard (Batal/Simpan); favorit muncul di view Favorit; arsip/kembalikan dari arsip; hapus ke sampah, kartu sampah hanya punya aksi Pulihkan & Hapus permanen, restore, hapus permanen hilang dari DB; dialog kelola tag terbuka; ekspor `vault-backup-YYYYMMDD.json` valid; impor mode merge menambah item | PASS |
| Pencarian & paginasi regresi | Deep link `?tag=qa-pagination&sort=title`: sortir A–Z, awal 20 dari 23 item, **Muat lebih banyak** menambah hingga 23/23 dan tombol tersembunyi, ganti view lewat shortcut mereset ke 20 item, **Reset filter** membersihkan query URL | PASS |
| Error JavaScript | Koleksi `pageerror` dan `console.error` di seluruh konteks pengujian | 0 error (di luar 2 error jaringan offline yang diharapkan) |

Total pemeriksaan live E2E: **83/83 PASS**.

## 2. Backend Test (`cd backend && npm test`)

Perintah: `npm test` (membuat/memastikan database test `bookmark_vault_test` dan menjalankan migrasi `001`–`004`).

Hasil: **62 test PASS, 13 suite, 0 fail, 0 skipped**.

| File/Suite | Jumlah test | Cakupan | Hasil |
| --- | --- | --- | --- |
| `backup.test.js` | 5 | Export lengkap, import replace, merge tanpa dedupe, payload invalid tidak mengubah DB, mode invalid `400` | PASS |
| `items.test.js` (CRUD, field baru, filter/sort/paginasi) | 14 | Validasi/CRUD lama, `favorite`/`archived`/`language`, filter, sort `newest/oldest/title/updated`, `limit`/`offset` + `X-Total-Count` | PASS |
| `linkPreview.test.js` | 12 | Normalisasi URL, blokir lokal/privat/kredensial, parser metadata, provider video, route error tanpa jaringan | PASS |
| `notes.test.js` | 5 | POST/PUT `notes`, trim/normalisasi, batas 1000 karakter, tipe invalid | PASS |
| `patch-item.test.js` | 5 | PATCH satu/beberapa field, field kosong/tak dikenal `400`, `404`, `updated_at` via trigger | PASS |
| `search.test.js` | 8 | Kolom `search_vector` + trigger + index GIN, multi-kata lintas kolom, frasa, fallback `ILIKE` substring judul/isi/tag, karakter khusus & input kosong aman, negasi `-`, trigger update, kombinasi filter/sort/paginasi/`X-Total-Count` | PASS |
| `static-pwa.test.js` | 5 | Manifest `200` + content-type + metadata/ikon, semua ikon `200` dengan dimensi/MIME benar, link manifest/favicon/apple-touch-icon di `index.html`, `/sw.js` `200` + `Cache-Control: no-cache`, static tidak mengganggu `/api/*` | PASS |
| `tags.test.js` | 4 | Daftar tag + count, rename/merge, validasi nama baru, hapus tag dari semua item | PASS |
| `trash.test.js` | 4 | Soft delete + `trashed=true`, restore, hapus permanen, validasi parameter | PASS |

## 3. Frontend Check (`cd frontend && npm run check`)

Perintah: `node --check sw.js js/*.js`.

Hasil: **PASS (exit code 0)** untuk `sw.js` dan 21 modul: `api.js`, `backup.js`, `bookmarklet.js`, `delete-dialog.js`, `dialogs.js`, `dom.js`, `filters.js`, `highlight.js`, `item-form.js`, `items.js`, `main.js`, `preview.js`, `pwa.js`, `shortcuts.js`, `state.js`, `tag-manager.js`, `tags.js`, `theme.js`, `title-autofill.js`, `ui.js`, `utils.js`.

## 4. Dokumentasi yang Diperbarui

| File | Perubahan |
| --- | --- |
| `SPEC.md` | Migrasi `004_pencarian_penuh`, kolom `search_vector`, trigger `vault_items_update_search_vector`, index GIN, semantik `search` FTS (`websearch_to_tsquery`) + fallback `ILIKE`; bagian Tahap 4: manifest, service worker & cakupan cache offline, API/cross-origin network-only, banner offline/pembaruan, tombol pasang, bookmarklet (`add/url/title` & pembersihan `history.replaceState`), tabel shortcut, batasan offline; cakupan test & struktur folder |
| `README.md` | Ringkasan fitur Tahap 4, panduan pencarian multi-kata/frasa, cara pasang PWA & batasan bahwa data tetap butuh koneksi, cara menambah bookmarklet, tabel shortcut keyboard, migrasi `004`, cakupan test, tautan laporan QA V3 |
| `TASK.md` | Task 4.7 (seluruh Task Tahap 4) ditandai selesai setelah pengujian lulus |
| `QA-REPORT-V3.md` | Laporan QA menyeluruh Tahap 4 ini (baru; `QA-REPORT-V2.md` tidak ditimpa) |

## 5. Catatan & Rekomendasi

1. Tidak ada bug fungsional, visual, atau error JavaScript yang menghalangi rilis pada cakupan pengujian Tahap 4.
2. Mode offline hanya menyimpan shell aplikasi; seluruh data tetap membutuhkan koneksi ke backend/PostgreSQL dan `/api/*` tidak pernah di-cache. Perilaku ini sudah diuji: offline menampilkan state error + **Coba lagi**, bukan data basi.
3. Pengujian fetch metadata link publik nyata dari internet tetap tidak dilakukan di lingkungan ini (sama seperti QA V2); alur preview/autofill diuji dengan respons `link-preview` terkontrol, sedangkan validasi dan parser backend diuji tanpa jaringan.
4. Setiap penambahan modul JS baru berikutnya wajib memperbarui daftar `PRECACHE_URLS` dan menaikkan `CACHE_VERSION` di `frontend/sw.js` agar mode offline tidak kehilangan modul baru. Setelah pengujian banner pembaruan, `frontend/sw.js` sudah dikembalikan ke `v2`.
5. Catatan minor non-blocking (di luar perubahan dokumentasi Task 4.7): jika pengguna mengetik tag terakhir tanpa menekan `Enter`/koma lalu langsung mengklik tombol simpan, komit tag saat blur dapat menambah baris chip sehingga posisi footer modal bergeser dan klik pertama bisa meleset. Pada pengujian ini tag dikomit dengan `Enter` sebelum menyimpan; disarankan menstabilkan tinggi/footer modal pada iterasi berikutnya.
