# Laporan QA V4 — Tahap 5 (UI/UX V2 — Arsip Editorial)

Tanggal pengujian: 30 Desember 2026
Cakupan: Task 5.12 — QA visual menyeluruh & dokumentasi Tahap 5

## Ringkasan

QA menyeluruh Tahap 5 selesai dengan hasil **PASS**. Design system **Arsip Editorial** (tipografi self-host, palet kertas terang/gelap, layout sidebar desktop, bottom nav mobile 5 slot, bottom sheet filter, menu aksi kartu, keyboard virtual, motion, dan `prefers-reduced-motion`) serta seluruh regresi alur v1–v4 berjalan tanpa error JavaScript dan tanpa overflow horizontal.

- **Backend test (`npm test`): 63/63 test PASS, 13 suite, 0 fail**
- **Frontend check (`npm run check`): PASS (exit code 0)** — sintaks `sw.js` dan 23 modul `js/*.js` valid
- **Live E2E Express + PostgreSQL + Playwright: 143/143 pemeriksaan PASS**
- **Error JavaScript selama E2E: 0 `pageerror`, 0 `console.error` tak terduga** (hanya error jaringan yang diharapkan saat simulasi offline)
- **Request eksternal (font/CDN): 0** — seluruh font dimuat dari origin lokal
- **Overflow horizontal 1280px, 768px, 390px, dan 320px: tidak ditemukan**
- **Screenshot QA baru: 18 file** di `screenshots/qa-v4/` (tidak menimpa `screenshots/qa/` maupun laporan QA lama)
- **Dokumentasi Tahap 5 diperbarui:** `SPEC.md`, `README.md`, `TASK.md`, `AGENTS.md`, `QA-REPORT-V4.md` (baru; `QA-REPORT.md`, `QA-REPORT-V2.md`, dan `QA-REPORT-V3.md` tidak diubah)

## Lingkungan Pengujian

| Komponen | Detail |
| --- | --- |
| OS | Linux (WSL2) |
| Node.js | v26.15.1 |
| Backend | Express 5.3.0, berjalan di `http://localhost:3100` |
| Database | PostgreSQL 18.6 via Docker (`postgres-dev`), database QA terisolasi `bookmark_vault_qa512_run4` dengan migrasi `001`–`004` dari kondisi kosong |
| Frontend | HTML/CSS/Vanilla JS ES module, disajikan Express dari origin yang sama |
| Browser otomasi | Playwright + Chromium 1260 headless |
| Viewport | Desktop 1280×900, tablet 768×1024, mobile 390×844, mobile 320×700, simulasi keyboard virtual 390×420, breakpoint 601px & 600×800 |
| Tema | Terang dan gelap (via preferensi tema aplikasi dan `colorScheme`) |

Catatan metode: live E2E memakai server Express dan PostgreSQL nyata tanpa intersepsi API aplikasi utama. Satu-satunya mock adalah `GET /api/link-preview` (metadata deterministik) agar alur autofill/preview tidak bergantung jaringan eksternal; route backend `link-preview` tetap diuji di `npm test`. Database QA dibuat baru, dimigrasi `001`–`004`, lalu diisi data uji melalui API/UI nyata. Uji offline memakai `context.setOffline(true)` pada Chromium setelah service worker mengontrol halaman.

## 1. Hasil Live E2E (Express + Playwright)

### 1.1 Tipografi self-host (online & offline)

| Pemeriksaan | Hasil |
| --- | --- |
| Instrument Sans, Instrument Serif (regular & italic), JetBrains Mono termuat via `document.fonts` | PASS |
| Body memakai Instrument Sans; heading memakai Instrument Serif; URL/kode memakai JetBrains Mono | PASS |
| Keempat file WOFF2 merespons `200` dengan `Content-Type: font/woff2` | PASS |
| Tidak ada request eksternal saat online (0 request ke Google Fonts/CDN) | PASS |
| Saat offline + reload: shell tampil, keempat face berstatus `loaded`, `document.fonts.check()` benar, body/heading/mono tetap memakai keluarga self-host | PASS |

### 1.2 Tema & responsif (desktop 1280, tablet 768, mobile 390/320)

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Tema terang default | `colorScheme: light` → `data-theme="light"`, `data-theme-preference="system"`, token `--canvas: #f4efe6`, `--surface: #fbf8f2`; tanpa overflow 1280px | PASS |
| Tema gelap desktop 1280 | Pilih **Gelap** dari menu tema → `data-theme="dark"`, `#theme-color-meta` = `#1d1b18`, `localStorage['vault-theme'] = 'dark'`, warna latar berbeda dan `--surface: #1d1b18`; menu tertutup & fokus kembali ke `#theme-button`; preferensi bertahan setelah reload | PASS |
| Tablet 768 terang/gelap | Sidebar tetap di kiri area daftar, navigasi tampilan tetap vertikal (bukan fixed), tombol Tambah mobile tersembunyi, tanpa overflow horizontal di kedua tema | PASS |
| Mobile 390 terang/gelap | Tema terang dan gelap aktif, latar gelap berbeda, tanpa overflow horizontal | PASS |
| Mobile 320 terang/gelap | Tema terang dan gelap aktif, `innerWidth === 320`, tanpa overflow horizontal | PASS |
| Breakpoint 601px vs 600px | 601px: sidebar (bukan bottom nav), `#open-add-mobile` tersembunyi, tanpa overflow. 600px: `#view-filter` fixed di bawah, `#open-add-mobile` tampil, tombol Tambah header tersembunyi, tanpa overflow | PASS |

### 1.3 Navigasi & layout

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Sidebar desktop | Sidebar filter di kiri area daftar; `#view-filter` vertikal (`flex-direction: column`); item tampilan aktif punya latar lembut berbeda + indikator kiri (`::before` opacity 1); label Aktif/Favorit/Arsip/Sampah; tombol Tambah header terlihat, tombol Tambah mobile tersembunyi | PASS |
| Menu utilitas header | Tombol **Lainnya** membuka menu berisi Bookmarklet/Ekspor/Impor/Pintasan, `aria-expanded` benar; Escape menutup dan mengembalikan fokus ke `#header-menu-button` | PASS |
| Bottom nav mobile 390 | Fixed di bawah layar, lebar penuh 390px, 5 slot berurutan **Aktif · Favorit · Tambah · Arsip · Sampah**; tombol Tambah di tengah (tipe `BUTTON`, centerX ±3px dari tengah), semua slot tinggi ≥48px; tombol Tambah header (`#open-add-item`) `display: none` | PASS |
| Bottom nav mobile 320 | 5 slot tetap muat tanpa overflow, setiap slot tinggi ≥48px dan lebar >0 | PASS |
| Bottom nav 3D & keyboard | Tombol Tambah tengah membuka dialog tambah yang sama (`#item-dialog`, heading "Tambah item"); klik Favorit/Arsip/Sampah/Aktif mengubah URL `?view=`, heading, dan daftar; state kosong tiap view tampil; item terakhir tidak tertutup bottom nav di 390px (padding bawah + scroll) | PASS |
| Menu utilitas mobile 320 | Menu menjadi bottom sheet fixed lebar penuh 320px, menempel bawah (setelah animasi `sheet-in` selesai), scroll internal, tanpa overflow | PASS |
| Toolbar & sinkronisasi | Navigasi sidebar Favorit mengubah URL/heading/daftar; shortcut angka 1/3/4 pindah view & URL; shortcut `/` fokus pencarian; `?` dan `n` membuka dialog yang benar | PASS |

### 1.4 Bottom sheet filter, menu aksi kartu & keyboard virtual

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Bottom sheet filter 390 | Menempel bawah, lebar ≤390px, select ber-font 16px, body dapat di-scroll internal; filter Tipe Snippet mengubah query API/URL, chip aktif, dan kontrol desktop (`input[name="type-filter"]`); filter Tag `qa` diterapkan tanpa menutup sheet; sort `title` sinkron ke `#sort-filter`; indikator jumlah filter aktif = 3 | PASS |
| Reset, Escape, backdrop | Reset di sheet mengosongkan filter, mengembalikan kontrol & menyembunyikan indikator tanpa menutup sheet; tombol Selesai/Escape menutup sheet dan fokus kembali ke `#filter-sheet-button`; klik backdrop menutup sheet | PASS |
| Bottom sheet filter gelap | Tampilan gelap 390px menempel bawah, tidak melebar, tanpa overflow | PASS |
| Menu aksi kartu mobile | Kartu mobile: `.item-actions-secondary` tersembunyi, tombol favorit/arsip inline tampil, tombol tiga titik tampil; menu berisi **Edit** dan **Hapus**; Escape menutup menu dan fokus kembali ke tombol menu; Edit membuka dialog edit; Hapus membuka `#delete-dialog` konfirmasi lama ("Pindahkan ke sampah?"); tombol favorit inline mengubah `aria-pressed` | PASS |
| Keyboard virtual | Input form mobile ber-font 16px (anti-zoom iOS); saat viewport disimulasikan menjadi 390×420 (keyboard virtual), dialog & input tetap dalam viewport, footer tidak terpotong, body dialog dapat di-scroll internal, mengetik memperbarui penghitung judul (`18/150`), tanpa overflow horizontal | PASS |
| Dirty guard mobile | Menekan Escape saat form berubah menahan penutupan (`#discard-prompt` tampil, dialog tetap terbuka); konfirmasi buang menutup dialog | PASS |
| Dialog tambah 320 | Dialog tidak melebar dari viewport 320px dan tidak menimbulkan overflow | PASS |

### 1.5 Motion & micro-interaction / `prefers-reduced-motion`

| Pemeriksaan | Hasil |
| --- | --- |
| Token `--duration-fast: 110ms`, `--duration-base: 170ms`, `--duration-slow: 240ms`, `--ease-motion: cubic-bezier(0.22, 1, 0.36, 1)` | PASS |
| Keyframes terpusat di `style.css`: `popover-in`, `modal-in`, `sheet-in`, `backdrop-in`, `toast-in`, `skeleton-shimmer`, `copy-label-in` | PASS |
| Menu tema memakai `popover-in` 170ms; dialog desktop memakai `modal-in` 240ms; toast memakai `toast-in` 170ms | PASS |
| Kartu daftar tidak memakai animasi stagger/load (`animation-name: none`) | PASS |
| Tombol Copy: label berubah ke "Tersalin", animasi `copy-label-in`, ikon fade ke centang, kembali ke "Copy" setelah ±1,8 detik, teks clipboard tetap mentah | PASS |
| `prefers-reduced-motion: reduce`: durasi animasi/transisi menu & item nav ≤0.01ms (praktis instan), shimmer skeleton `display: none`, transform tekan dimatikan; ganti tema tetap instan | PASS |
| Bottom nav indikator & tombol Tambah tengah memakai feedback tekan `scale(0.97)` ±90ms (token CSS) dan hanya `transform`/`opacity`; hover/focus tanpa lift/shadow | PASS |

### 1.6 Regresi seluruh alur v1–v4

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Tipografi, palet & shell | Font self-host, token palet terang/gelap, header, sidebar, menu utilitas, skip link/fokus (audit Tahap 5.11) | PASS |
| CRUD bookmark | Tambah bookmark dengan catatan multi-baris berisi `<b>aman</b>`: tersimpan, tampil sebagai teks aman (`textContent`, tanpa elemen HTML dieksekusi); link buka memakai `target="_blank"` + `rel="noopener noreferrer"`; penghitung judul 16/150 dan catatan 22/1000 | PASS |
| CRUD snippet & Copy | Tambah snippet JavaScript dengan badge bahasa; blok kode & highlight tampil; tombol Copy menyalin teks mentah persis ke clipboard; label/ikon crossfade; toast | PASS |
| Edit, favorit, arsip, sampah | Edit bookmark memperbarui kartu; favorit inline `aria-pressed`; arsip menghilangkan dari Aktif, muncul di Arsip, bisa dikembalikan; hapus ke Sampah lewat dialog kustom; kartu Sampah hanya punya Pulihkan & Hapus permanen; restore kembali ke Aktif; hapus permanen hilang dari Sampah dan API | PASS |
| Pencarian & paginasi | Awal 20 dari 24 item + tombol **Muat lebih banyak** → 24/24 dan tombol tersembunyi; pencarian `performa` & multi-kata `performa query` menemukan item yang sama dan sinkron ke `?q=`; tombol clear mengembalikan daftar | PASS |
| Filter desktop & sortir | Filter Tipe Snippet + URL `?type=snippet`; popover tag terbuka, memilih tag `qa` menyaring dan menutup popover; 2 chip filter aktif; sort `title` menempatkan "Contoh Kode Express" teratas; **Reset filter** mengosongkan URL, kontrol, chip, dan daftar kembali 20 item | PASS |
| Manajemen tag | Dialog kelola tag: rename `tag-lama` → `tag-baru`; merge `tag-baru` → `qa` (tanpa duplikat, jumlah bertambah); hapus `tag-hapus` melepas dari semua item; tombol Selesai & Escape menutup dialog | PASS |
| Backup JSON | Ekspor mengunduh `vault-backup-YYYYMMDD.json` dengan `version: 1` dan item lengkap (25 item termasuk arsip/sampah); dialog impor menampilkan peringatan mode **Ganti semua** dan menyembunyikannya saat kembali ke **Gabungkan**; impor mode merge menambah item (total 26) | PASS |
| Bookmarklet | Dialog bookmarklet memuat kode `javascript:` dengan origin aktif, tautan draggable, salin ke clipboard berhasil, Escape menutup dan fokus kembali ke tombol menu; membuka URL `?add=1&url=...&title=...&sort=title#bagian` membuka dialog tambah terisi URL & judul, membersihkan parameter `add/url/title` sambil mempertahankan `sort=title` dan hash | PASS |
| Shortcut keyboard | `/`, `?`, `n`, `1`, `3`, `4` bekerja sesuai konteks; tidak memicu saat fokus di input/dialog; Escape menutup dialog | PASS |
| PWA & service worker | Service worker terdaftar & mengontrol halaman; cache `vault-shell-v7` memuat keempat font dan modul `header-menu.js`/`filter-sheet.js`; cache shell tidak berisi `/api/*` atau `/sw.js`; manifest valid (`display: standalone`, ikon 192/512) | PASS |
| Mode offline | Offline + reload: shell & tipografi tetap tampil dari cache, banner offline muncul; `/api/*` gagal dan menampilkan state **Gagal memuat item** + tombol **Coba lagi** tanpa data basi; kembali online → banner hilang, **Coba lagi** memuat data normal | PASS |
| Error JavaScript | Koleksi `pageerror`, `console.error`, dan request eksternal di konteks desktop & mobile | 0 error, 0 request eksternal (di luar error jaringan offline yang diharapkan) |

Total pemeriksaan live E2E: **143/143 PASS**.

## 2. Backend Test (`cd backend && npm test`)

Perintah: `npm test` (memastikan database test `bookmark_vault_test` dan menjalankan migrasi `001`–`004`).

Hasil: **63 test PASS, 13 suite, 0 fail, 0 skipped**.

| File/Suite | Jumlah test | Cakupan | Hasil |
| --- | --- | --- | --- |
| `backup.test.js` | 5 | Export lengkap, import replace, merge tanpa dedupe, payload invalid tidak mengubah DB, mode invalid `400` | PASS |
| `items.test.js` (CRUD, field baru, filter/sort/paginasi) | 14 | Validasi/CRUD lama, `favorite`/`archived`/`language`, filter, sort `newest/oldest/title/updated`, `limit`/`offset` + `X-Total-Count` | PASS |
| `linkPreview.test.js` | 12 | Normalisasi URL, blokir lokal/privat/kredensial, parser metadata, provider video, route error tanpa jaringan | PASS |
| `notes.test.js` | 5 | POST/PUT `notes`, trim/normalisasi, batas 1000 karakter, tipe invalid | PASS |
| `patch-item.test.js` | 5 | PATCH satu/beberapa field, field kosong/tak dikenal `400`, `404`, `updated_at` via trigger | PASS |
| `search.test.js` | 8 | Kolom `search_vector` + trigger + index GIN, multi-kata lintas kolom, frasa, fallback `ILIKE` substring judul/isi/tag, karakter khusus & input kosong aman, negasi `-`, trigger update, kombinasi filter/sort/paginasi/`X-Total-Count` | PASS |
| `static-pwa.test.js` | 6 | Manifest `200` + content-type + metadata/ikon, semua ikon `200`, semua font self-host `200` `font/woff2`, link manifest/favicon/apple-touch-icon di `index.html`, `/sw.js` `200` + `Cache-Control: no-cache`, static tidak mengganggu `/api/*` | PASS |
| `tags.test.js` | 4 | Daftar tag + count, rename/merge, validasi nama baru, hapus tag dari semua item | PASS |
| `trash.test.js` | 4 | Soft delete + `trashed=true`, restore, hapus permanen, validasi parameter | PASS |

## 3. Frontend Check (`cd frontend && npm run check`)

Perintah: `node --check sw.js js/*.js`.

Hasil: **PASS (exit code 0)** untuk `sw.js` dan 23 modul: `api.js`, `backup.js`, `bookmarklet.js`, `delete-dialog.js`, `dialogs.js`, `dom.js`, `filter-sheet.js`, `filters.js`, `header-menu.js`, `highlight.js`, `item-form.js`, `items.js`, `main.js`, `preview.js`, `pwa.js`, `shortcuts.js`, `state.js`, `tag-manager.js`, `tags.js`, `theme.js`, `title-autofill.js`, `ui.js`, `utils.js`.

## 4. Screenshot QA Baru (`screenshots/qa-v4/`)

Seluruh screenshot diambil dari build final yang sama dengan hasil E2E. Folder dan laporan QA lama tidak ditimpa.

| File | Isi |
| --- | --- |
| `01-desktop-1280-light.png` | Desktop 1280px tema terang: header, sidebar navigasi vertikal + filter, daftar editorial |
| `02-desktop-1280-dark.png` | Desktop 1280px tema gelap |
| `03-desktop-header-menu-light.png` | Menu utilitas header Desktop (Bookmarklet/Ekspor/Impor/Pintasan) |
| `04-tablet-768-light.png` | Tablet 768px tema terang: sidebar tetap tampil |
| `05-tablet-768-dark.png` | Tablet 768px tema gelap |
| `06-mobile-390-light.png` | Mobile 390px tema terang: bottom nav 5 slot dengan tombol Tambah tengah |
| `07-mobile-390-dark.png` | Mobile 390px tema gelap |
| `08-mobile-320-light.png` | Mobile 320px tema terang tanpa overflow |
| `09-mobile-320-dark.png` | Mobile 320px tema gelap tanpa overflow |
| `10-mobile-filter-sheet-light.png` | Bottom sheet filter mobile (terang) dengan 3 filter aktif |
| `11-mobile-filter-sheet-dark.png` | Bottom sheet filter mobile (gelap) |
| `12-mobile-card-menu-light.png` | Menu aksi kartu mobile tiga titik (Edit/Hapus) |
| `13-mobile-add-keyboard-dark.png` | Dialog tambah gelap dengan simulasi keyboard virtual & penghitung karakter |
| `14-mobile-320-add-dialog-dark.png` | Dialog tambah di viewport 320px (gelap) |
| `15-mobile-empty-state-light.png` | Empty state view Sampah di mobile |
| `16-offline-shell.png` | Shell offline dari cache + banner offline + state error API + font self-host |
| `17-desktop-tag-popover.png` | Popover tag desktop |
| `18-mobile-320-header-menu-dark.png` | Menu utilitas mobile sebagai bottom sheet di 320px (gelap) |

## 5. Dokumentasi yang Diperbarui

| File | Perubahan |
| --- | --- |
| `SPEC.md` | Menambahkan bagian **7. Design System — Arsip Editorial** (tipografi self-host & skala teks, palet light/dark, layout sidebar & bottom nav mobile, aturan komponen/aksesibilitas, sistem motion & `prefers-reduced-motion`), memperbarui deskripsi navigasi tampilan & fitur mobile, cakupan cache font/modul SW, cakupan test font WOFF2, tautan QA V4, dan struktur folder (`fonts/`, `header-menu.js`, `filter-sheet.js`, `QA-REPORT-V4.md`) |
| `README.md` | Ringkasan **Fitur Tahap 5 (Arsip Editorial)**, pembaruan deskripsi tampilan daftar & tema, catatan cache font offline, cakupan test font, dan tautan laporan QA V4 |
| `TASK.md` | Task 5.12 dicentang setelah seluruh Task Tahap 5 lulus pengujian |
| `AGENTS.md` | Catatan tahap aktif menjadi **Tahap 5 V2 — UI/UX Arsip Editorial (selesai)**; aturan desain diperbarui dengan identitas Arsip Editorial, tipografi self-host, layout responsif sidebar/bottom nav, bottom sheet, dan `prefers-reduced-motion` |
| `QA-REPORT-V4.md` | Laporan QA menyeluruh Tahap 5 ini (baru; laporan QA lama tidak diubah) |

## 6. Catatan & Rekomendasi

1. Tidak ada bug fungsional, visual, atau error JavaScript yang menghalangi rilis pada cakupan pengujian Tahap 5.
2. Tipografi self-host terbukti tetap termuat saat offline karena keempat file WOFF2 masuk daftar precache `vault-shell-v7`; tidak ada request eksternal ke Google Fonts/CDN.
3. Perilaku offline tetap sesuai keputusan sebelumnya: hanya shell, ikon, font, dan modul UI yang di-cache; seluruh data `/api/*` network-only dan tidak pernah di-cache.
4. Pengujian fetch metadata link publik nyata dari internet tetap tidak dilakukan (sama seperti QA V2–V3); alur preview/autofill diuji dengan respons `link-preview` terkontrol, sedangkan validasi dan parser backend diuji tanpa jaringan.
5. Setiap penambahan modul JS baru atau aset shell/font berikutnya wajib memperbarui `PRECACHE_URLS` dan menaikkan `CACHE_VERSION` di `frontend/sw.js` agar mode offline tidak kehilangan aset baru.
6. Task Tahap 5 selesai; tidak ada task lanjutan yang tercatat di `TASK.md` saat laporan ini dibuat.
