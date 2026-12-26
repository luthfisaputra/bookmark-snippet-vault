# Laporan QA — Redesign UI/UX Tahap 5

Tanggal pengujian: 26 Desember 2026

## Ringkasan

QA menyeluruh Tahap 5 selesai dengan hasil **PASS**. Seluruh skenario fungsional, regresi, tema, mobile, dan pengecekan route backend lulus tanpa temuan bug yang menghalangi rilis. Tidak ada perubahan database maupun perubahan kode aplikasi pada tahap ini.

- **18 skenario QA utama: PASS**
- **Regresi Tahap 3 (preview bookmark): 12/12 PASS**
- **Regresi Tahap 4 (judul otomatis): 6/6 PASS**
- **Live smoke test frontend + backend nyata: PASS**
- **Error JavaScript (`pageerror`) selama pengujian: 0**
- **Overflow horizontal pada 390px & 320px: tidak ditemukan**

## Lingkungan Pengujian

| Komponen | Detail |
| --- | --- |
| OS | Linux |
| Node.js | v22.23.5 |
| Backend | Express 5.3.0, berjalan di `http://localhost:3000` |
| Database | PostgreSQL via Docker (`postgres-dev`), 4 item nyata |
| Frontend | HTML/CSS/Vanilla JS, server statis di `http://localhost:4173` |
| Browser otomasi | Playwright 1.66.1, Chromium headless |
| Viewport | Desktop 1440×1000, mobile 390×844, mobile 320×700 |

Catatan metode: skenario frontend deterministik menggunakan intersepsi route Playwright untuk `GET/POST/PUT/DELETE /api/items` dan `GET /api/link-preview` (termasuk simulasi respons lambat, gagal 500/502, dan retry). Backend nyata diuji terpisah melalui HTTP dan live smoke test. Lingkungan QA tidak memiliki akses DNS/internet keluar, sehingga fetch metadata publik nyata berakhir timeout; route tetap aktif dan mengembalikan JSON error yang benar.

## 1. Autofill Judul & Aksi Edit

| Skenario | Hasil |
| --- | --- |
| Mode tambah: URL valid memicu status **"Mengambil judul…"** lalu judul terisi otomatis | PASS |
| Judul yang sudah diketik manual tidak ditimpa saat respons autofill datang | PASS |
| Respons lama diabaikan ketika URL diubah sebelum respons pertama selesai | PASS |
| Kegagalan API menampilkan error inline non-blocking; field judul tetap bisa diisi dan form tetap dapat disimpan | PASS |
| Mode edit: perubahan URL tidak memicu fetch judul otomatis | PASS |
| Mode edit: tombol **"Ambil judul"** memicu loading, menonaktifkan tombol saat proses, lalu mengisi judul | PASS |
| Mode edit: tombol **"Ambil judul"** tersembunyi untuk item snippet dan saat mode tambah | PASS |
| Judul hasil autofill/Ambil judul terdeteksi sebagai perubahan dirty | PASS |

## 2. Dirty Guard

| Skenario | Hasil |
| --- | --- |
| Menutup dialog setelah judul terisi autofill memunculkan `#discard-prompt` | PASS |
| Tombol **"Lanjut mengedit"** menutup prompt dan mempertahankan isi form | PASS |
| Tombol **"Buang perubahan"** menutup dialog tanpa menyimpan | PASS |
| Escape saat prompt tampil menutup prompt terlebih dahulu; Escape berikutnya memunculkan prompt lagi | PASS |
| Perubahan judul pada mode edit melalui aksi eksplisit memicu dirty guard | PASS |
| Dialog edit yang tidak diubah dapat ditutup tanpa prompt | PASS |

## 3. Regresi Fungsional

| Area | Skenario yang diuji | Hasil |
| --- | --- | --- |
| Daftar item | Data awal termuat, status jumlah item, chip platform (YouTube/domain), fokus heading setelah simpan/hapus | PASS |
| Validasi form | Judul wajib, URL wajib, format URL harus `http://`/`https://`, fokus ke field error pertama | PASS |
| Tambah bookmark | `POST /api/items`, tag bersih dari spasi/duplikat/kapitalisasi, toast, daftar refresh, fokus heading | PASS |
| Tambah snippet | `POST /api/items`, field URL/kode bertukar sesuai tipe, tombol Copy menyalin isi ke clipboard, feedback **"Tersalin"** + toast | PASS |
| Edit item | `PUT /api/items/:id`, judul/URL baru tersimpan, toast **"Item berhasil diperbarui."**, fokus heading | PASS |
| Filter & URL | Pencarian (`q`), filter tipe, filter tag via popover + pencarian tag, chip filter aktif, reset, klik tag pada kartu, deep link URL, state kosong | PASS |
| Dialog hapus | Dialog kustom `#delete-dialog`, Batal, Escape, error inline saat gagal, retry sukses, toast, fokus heading | PASS |
| Toast & error UI | Toast sukses/gagal, error simpan inline mempertahankan isi form dan tombol retry bisa digunakan, error GET item + tombol **"Coba lagi"** | PASS |
| Backend error JSON | `GET /api/unknown` → 404 JSON, JSON rusak → 400 JSON, body terlalu besar → 413 JSON, item tidak ada → 404 JSON, filter ganda → 400 JSON, `/api/health` → 200 JSON | PASS |

## 4. Mode Gelap & Sinkronisasi Tema

| Skenario | Hasil |
| --- | --- |
| Pilihan tema **Ikuti sistem / Terang / Gelap** tersedia di picker | PASS |
| Menu tema dapat ditutup dengan Escape (fokus kembali ke tombol), klik di luar, dan focusout | PASS |
| `localStorage['vault-theme']` menyimpan pilihan dan tetap berlaku setelah reload | PASS |
| Perubahan tema tersinkron antar-tab melalui event storage | PASS |
| Pilihan **Ikuti sistem** mengikuti perubahan `prefers-color-scheme` | PASS |
| `data-theme`, `data-theme-preference`, `#theme-color-meta` ikut berubah; warna latar terang/gelap berbeda | PASS |

## 5. Tampilan, Tema, dan Mobile

| Skenario | Hasil |
| --- | --- |
| Desktop terang & gelap: keterbacaan daftar, kode, chip platform, preview video, modal, dialog hapus, toast | PASS |
| Mobile 390px: daftar, menu tema, popover tag, filter tipe, modal tambah — tanpa overflow horizontal | PASS |
| Mobile 320px tema gelap: daftar, menu tema, modal tambah — tanpa overflow horizontal | PASS |
| Interaksi filter dan modal pada layar sentuh tetap berfungsi | PASS |
| Tidak ada error JavaScript selama seluruh skenario | PASS |

## 6. Backend `/api/link-preview`

| Pengujian | Respons | Hasil |
| --- | --- | --- |
| Route terpasang di `/api/link-preview` | `GET` tanpa parameter → `400 application/json` `{"error":"A valid http or https URL is required."}` | PASS |
| Validasi protokol | `ftp://example.com` → `400 application/json` | PASS |
| Blokir alamat lokal | `http://127.0.0.1:3000/api/health` → `400 application/json` `{"error":"URL is not allowed."}` | PASS |
| URL publik (lingkungan tanpa DNS keluar) | `https://example.com` → `504 application/json` timeout yang konsisten | PASS (route aktif; kegagalan eksternal sesuai kondisi lingkungan) |

## 7. Screenshot QA

Semua screenshot tersimpan di `screenshots/qa/`. Data daftar pada screenshot memakai fixture deterministik agar tampilan konsisten dan tidak bergantung pada akses jaringan.

| File | Keterangan |
| --- | --- |
| `01-desktop-light.png` | Daftar item desktop tema terang, termasuk preview bookmark video |
| `02-desktop-dark.png` | Daftar item desktop tema gelap |
| `03-autofill-loading.png` | Modal tambah dengan status **"Mengambil judul…"** |
| `04-autofill-success.png` | Judul berhasil terisi otomatis dari link |
| `05-dirty-guard.png` | Prompt perubahan belum disimpan |
| `06-autofill-error.png` | Error inline non-blocking saat judul gagal diambil |
| `07-edit-explicit-title.png` | Modal edit dengan aksi **"Ambil judul"** |
| `08-delete-dialog.png` | Dialog hapus kustom |
| `09-toast-success.png` | Toast sukses setelah menambah item |
| `10-mobile-390-light.png` | Tampilan mobile 390px tema terang |
| `11-mobile-320-dark.png` | Tampilan mobile 320px tema gelap |
| `12-mobile-320-modal-dark.png` | Modal tambah mobile 320px tema gelap |

## 8. Catatan & Rekomendasi

1. Tidak ada bug fungsional atau visual yang ditemukan pada cakupan pengujian Tahap 5.
2. Pengujian live metadata publik dari internet sebaiknya diulang di lingkungan dengan akses DNS/internet untuk memverifikasi judul hasil fetch nyata; jalur sukses dan error di frontend sudah terverifikasi dengan respons terkontrol.
3. Live smoke test terhadap backend nyata (`http://localhost:4173` + `http://localhost:3000`) berhasil memuat 4 item tersimpan, membuka/menutup modal, dan tidak menghasilkan error JavaScript.

## 9. Regresi Modularisasi Frontend (V2 Tahap 2 · Task 2.6)

Tanggal pengujian: 26 Desember 2026

Setelah pemecahan `frontend/app.js` menjadi modul ES di `frontend/js/` selesai, QA regresi dijalankan ulang terhadap server nyata `http://localhost:3000` dengan Playwright Chromium (desktop 1440×1000, mobile 390×844, mobile 320×700).

| Area | Hasil |
| --- | --- |
| Live smoke test: halaman + data nyata termuat | PASS |
| Route `/api/*` tak dikenal & `/app.js` lama → 404 JSON; `/js/main.js` → 200 JS; `/api/health` → 200 | PASS |
| Daftar item: chip platform, fallback domain, preview video, skeleton/empty/error state, "Coba lagi" | PASS |
| Snippet: lipat/buka kode, tombol Copy + feedback "Tersalin" + toast | PASS |
| Mode gelap/terang/sistem, persistensi reload, sinkron antar-tab, menu tema + Escape | PASS |
| Filter & URL: deep link `q`/tipe/tag, debounce, popover + pencarian tag, chip, reset, klik tag kartu, `popstate`, empty state | PASS |
| Modal tambah/edit: validasi, tukar field URL/kode, tag chip/saran, tambah/edit bookmark & snippet, error simpan | PASS |
| Autofill judul: manual tidak tertimpa, respons lama diabaikan, error inline non-blocking, tombol "Ambil judul" | PASS |
| Dirty guard: prompt, "Lanjut mengedit", Escape, "Buang perubahan" | PASS |
| Dialog hapus: Batal/Escape, error inline + retry, respons 404 + toast error | PASS |
| Toast sukses/error dan fokus heading setelah simpan/hapus | PASS |
| Mobile 390 & 320: daftar, menu tema, popover tag, modal tambah tanpa overflow horizontal | PASS |
| Error JavaScript (`pageerror` + `console.error` non-jaringan) | 0 |

Hasil total: **33/33 skenario PASS**, `npm run check` (sintaks 15 modul) lulus, dan 34 test backend lulus.
