# Model Ancaman dan Checklist Keamanan

Dokumen ini menetapkan aset, aktor, ancaman, dan kontrol keamanan untuk Bookmark & Snippet Vault V3 yang online, multi-user, dan memakai autentikasi. Kontrol yang dinyatakan di sini adalah persyaratan yang perlu diuji; keberadaannya di dokumen bukan bukti bahwa implementasinya sudah selesai.

## Aset yang Dilindungi

| Aset | Dampak bila terekspos atau disalahgunakan |
| --- | --- |
| Bookmark, snippet, tag, catatan, status favorit/arsip/sampah, dan metadata (`vault_items`) | Kebocoran konten, perubahan atau penghapusan data, serta pelanggaran privasi antar-user. |
| Kredensial akun, termasuk email dan hash password | Pengambilalihan akun dan penggunaan ulang kredensial pada layanan lain. Hash password tidak boleh dikembalikan melalui API atau ditulis ke log. |
| Sesi login dan cookie `vault_session` | Pengambilalihan akun sampai sesi kedaluwarsa atau dicabut. |
| Token undangan, verifikasi email, dan reset password | Pendaftaran tanpa izin, pengambilalihan akun, atau penyalahgunaan undangan. Token mentah hanya ditampilkan/dikirim saat diperlukan; penyimpanan server menggunakan hash. |
| Database, konfigurasi, secret aplikasi/SMTP, dan backup | Pengambilalihan layanan, akses ke semua data, atau pemulihan yang gagal. |

## Aktor

| Aktor | Kemampuan dan batas kepercayaan |
| --- | --- |
| Anonim | Dapat mengakses halaman publik dan endpoint autentikasi yang memang publik; tidak boleh membaca atau mengubah data akun. |
| User biasa | Dapat mengelola akun dan item miliknya sendiri; input, ID item, serta data impor tetap dianggap tidak tepercaya. |
| Admin | Dapat mengelola undangan sesuai perannya; hak admin tidak dengan sendirinya memberi akses ke item privat user lain. |
| Penyerang | Dapat mengirim request anonim atau sebagai akun yang dikuasai, menebak ID/token, mengirim input berbahaya, dan mencoba mengeksploitasi konfigurasi atau jaringan deployment. |

## Ancaman dan Mitigasi yang Dapat Diuji

| Ancaman | Mitigasi wajib | Cara verifikasi |
| --- | --- | --- |
| **IDOR dan kebocoran antar-user** | Setiap operasi item, tag, trash/restore, dan backup harus memakai `user_id` dari sesi terautentikasi pada query baca maupun tulis. Jangan mengandalkan ID objek saja; respons untuk objek user lain tidak mengungkapkan isinya. | Buat dua user. Pastikan user B tidak dapat melihat, membaca, mengubah, menghapus, memulihkan, atau mengekspor data user A dengan mengubah ID/request. Uji semua endpoint item/tag/backup; akses ID milik user lain ditolak (umumnya `404`). Verifikasi import `replace` user A tidak mengubah data B. |
| **Pencurian sesi/cookie dan session fixation** | Buat token sesi acak yang sulit ditebak dan simpan hanya hash-nya di database. Cookie wajib `HttpOnly`, `SameSite=Lax`, `Path=/`, berumur terbatas, dan `Secure` di production melalui HTTPS. Terbitkan sesi baru saat login (jangan menerima ID sesi pra-login), serta cabut sesi saat logout, kedaluwarsa, reset password, dan sesuai kebijakan perubahan password. Jangan simpan token sesi di `localStorage` atau log. | Pastikan token sesi berubah setelah login; cookie memiliki atribut yang diwajibkan. Buktikan sesi yang logout, kedaluwarsa, atau dicabut ditolak, dan reset password mencabut semua sesi. Periksa respons dan log tidak memuat token mentah. |
| **CSRF** | Pertahankan model single-origin tanpa CORS terbuka. Periksa `Origin` (dan fallback `Referer` bila diperlukan) pada request API yang mengubah data; tolak origin yang tidak sesuai di production. Gunakan `SameSite=Lax` sebagai lapisan tambahan, bukan satu-satunya perlindungan. | Request mutasi same-origin berhasil; request dengan origin asing ditolak `403`. Pastikan pengecekan berlaku pada endpoint mutasi yang dilindungi, termasuk autentikasi sensitif. |
| **Brute force / login abuse dan enumerasi email** | Terapkan rate limit pada login, pendaftaran, lupa password, pengiriman ulang verifikasi, dan `link-preview`; berikan `429` dengan `Retry-After` saat batas terlampaui. Gunakan respons generik untuk login, lupa password, dan kirim ulang verifikasi agar tidak membocorkan keberadaan akun. Tidak mengekspos detail internal dalam respons. | Uji batas rate limit dan header `Retry-After`. Bandingkan pesan untuk email terdaftar/tidak terdaftar pada login, lupa password, dan verifikasi ulang; respons tidak boleh mengungkap status akun. |
| **XSS pada konten user atau hasil preview** | Render teks user dan metadata preview memakai `textContent`/node DOM; jangan menyisipkan string mentah ke `innerHTML`. Terapkan CSP ketat tanpa `unsafe-inline`, serta validasi/encoding sesuai konteks untuk nilai yang ditampilkan. | Simpan judul, URL, catatan, dan hasil preview berisi payload HTML/script. Pastikan payload tampil sebagai teks dan tidak berjalan; periksa header CSP dan ketiadaan handler/script inline yang tidak diizinkan. |
| **SSRF pada `link-preview`** | Izinkan hanya URL `http`/`https`. Tolak loopback, jaringan privat, link-local, alamat metadata cloud, dan host lokal untuk IPv4 maupun IPv6 setelah resolusi DNS. Validasi alamat hasil resolusi dan setiap redirect; batasi redirect, waktu tunggu, ukuran respons, dan jenis konten. Jangan meneruskan secret internal. | Uji skema terlarang, localhost/IP privat dan link-local, hostname yang resolve ke alamat terlarang, redirect menuju host terlarang, redirect berantai, timeout, dan respons terlalu besar. Pastikan request dibatasi/ditolak dan endpoint juga terkena rate limit. |
| **Penyalahgunaan import/export** | Validasi struktur, tipe, dan ukuran input impor; abaikan field internal/owner dari payload dan tetapkan kepemilikan dari sesi saat ini. Operasi merge/replace dan ekspor harus dibatasi ke data user aktif. Jangan mengizinkan isi impor menunjuk atau mengambil alih item user lain. | Impor payload dengan `user_id`/ID milik user lain tidak mengubah kepemilikan atau data user tersebut. Verifikasi ekspor hanya berisi data pemilik, serta merge/replace hanya berdampak pada akun yang menjalankannya. Uji input malformed dan berukuran di luar batas. |
| **Token bocor ke log atau respons** | Jangan mencatat password, cookie, header autentikasi, token undangan/verifikasi/reset, atau URL yang memuat token. Jangan mengirim `token_hash`, `password_hash`, stack trace, query, atau secret kepada klien. Redaksi data sensitif di semua jalur log dan error. | Tangkap log saat login, reset, verifikasi, undangan, dan terjadi error; cari nilai token/password/cookie uji dan pastikan tidak ada. Periksa body respons sukses dan gagal tidak memuat hash atau detail internal. |
| **Secret masuk ke repository** | Simpan secret hanya di environment/secret store; gunakan contoh nilai placeholder di file contoh. Abaikan file env berisi secret dan backup lokal dari Git. Jangan menaruh kredensial nyata di dokumentasi, konfigurasi, log, atau image. | Periksa status dan isi file yang akan dikomit; jalankan pemeriksaan secret pada perubahan/repository dan pastikan hasil positif ditangani sebelum merge. Verifikasi file contoh tidak berisi kredensial aktif. |
| **Risiko deployment: port database terbuka atau tanpa HTTPS** | Pada deployment produksi, database tidak boleh dipublikasikan ke host/internet; backend hanya diakses melalui reverse proxy. Batasi firewall ke port layanan yang diperlukan, gunakan HTTPS untuk semua trafik publik, wajibkan `COOKIE_SECURE=true`, dan jangan menaruh secret produksi di repo. | Periksa konfigurasi Compose produksi: service DB tidak memiliki `ports`, backend tidak dipublikasikan langsung, dan hanya reverse proxy yang membuka port publik. Smoke test HTTPS memastikan cookie `Secure`; uji konfigurasi produksi menolak URL non-HTTPS atau cookie tidak aman. |

## Checklist Verifikasi

Checklist berikut menjadi cakupan verifikasi pada Tahap 4 dan Tahap 6. Tandai selesai hanya setelah hasil uji atau pemeriksaan yang relevan tersedia.

### Tahap 4 — Hardening keamanan

- [ ] Respons HTML dan API memiliki CSP ketat tanpa `unsafe-inline`, `X-Content-Type-Options`, `Referrer-Policy`, dan `Permissions-Policy`; HSTS aktif di production.
- [ ] Request mutasi dengan `Origin` asing ditolak `403`, sementara request same-origin berhasil.
- [ ] Cookie sesi memiliki `HttpOnly`, `SameSite=Lax`, `Path=/`, masa berlaku yang wajar, dan `Secure` di production.
- [ ] Login menerbitkan sesi baru; sesi yang kedaluwarsa, dicabut, atau di-logout ditolak. Reset password mencabut semua sesi dan perubahan password mencabut sesi lain sesuai kebijakan.
- [ ] Rate limit endpoint login, forgot-password, resend-verification, register, dan link-preview menghasilkan `429` serta `Retry-After`.
- [ ] Respons login, forgot-password, dan resend-verification tidak membedakan keberadaan akun.
- [ ] Token verifikasi, reset, dan undangan hanya dapat digunakan sekali, memiliki masa berlaku, dan undangan terikat email tidak dapat dipakai oleh alamat lain.
- [ ] Uji IDOR mencakup endpoint item, tag, backup, trash, restore, dan penghapusan untuk sedikitnya dua user.
- [ ] Uji XSS dan SSRF link-preview mencakup payload aktif, alamat privat/lokal, resolusi DNS, redirect, batas waktu, dan ukuran respons.
- [ ] Import/export tervalidasi dan hanya memengaruhi data user yang sedang terautentikasi.
- [ ] Tidak ada `password_hash`, `token_hash`, token mentah, password, atau cookie di respons maupun log; error tidak membocorkan stack, query, atau secret.
- [ ] Konfigurasi production mewajibkan HTTPS dan cookie aman; health/error response tidak membocorkan detail internal.

### Tahap 6 — QA dan E2E

- [ ] E2E dua user membuktikan isolasi di UI dan API; export A tidak memuat data B dan import `replace` A tidak memengaruhi B.
- [ ] E2E sesi membuktikan akses tanpa login, logout, sesi berakhir/dicabut, verifikasi, reset password, dan perubahan password berjalan sesuai kontrol.
- [ ] Pemeriksaan PWA membuktikan Cache Storage tidak menyimpan `/api/*` atau data user dan logout tidak meninggalkan data pribadi.
- [ ] Suite backend, frontend check, dan E2E keamanan berjalan di CI tanpa bergantung pada SMTP/jaringan nyata.
- [ ] Smoke test deployment memverifikasi HTTPS, atribut cookie production, healthcheck, dan tidak adanya port database/backend yang terbuka ke publik.
- [ ] Prosedur backup dan restore diuji pada database terpisah; pemulihan mencakup akun, relasi kepemilikan, dan item.
- [ ] Temuan uji keamanan ditangani sebelum rilis; hasil dan keterbatasan verifikasi dicatat dalam laporan QA V3.

## Kebijakan Rotasi Secret dan Backup Database

- **Kredensial database dan secret aplikasi:** gunakan secret store atau environment deployment dengan akses minimum; jangan masukkan ke Git atau image. Rotasi secara berkala sekurang-kurangnya setiap 90 hari, dan segera setelah dugaan kebocoran, pergantian personel yang memiliki akses, atau perubahan lingkungan. Setelah rotasi, cabut nilai lama dan verifikasi aplikasi sehat tanpa mencetak nilai secret.
- **Backup:** ambil backup database terenkripsi setiap hari, simpan salinan di lokasi terpisah dari host utama, dan batasi aksesnya kepada operator yang berwenang. Terapkan retensi minimum 7 backup harian, 4 mingguan, dan 12 bulanan; jangan menyimpan backup tanpa perlindungan yang setara dengan database aktif.
- **Pemulihan:** lakukan uji restore ke database terisolasi setidaknya setiap kuartal dan setelah perubahan besar pada skema/prosedur backup. Pastikan akun, item, dan relasi `user_id` pulih dengan benar, lalu hapus salinan uji secara aman. Catat waktu backup, hasil pemeriksaan, dan hasil restore tanpa memasukkan secret ke laporan.
