# Project Instructions: Bookmark & Snippet Vault

## Konteks Project
Aplikasi web fullstack skala kecil (MVP) mode **single-user lokal** (tanpa login/auth) untuk menyimpan dan mencari bookmark URL serta potongan kode penting.

## Tech Stack
- **Backend:** Node.js + Express.js (JavaScript)
- **Database:** PostgreSQL lokal via Docker, menggunakan driver `pg` (`node-postgres`) dengan SQL murni (tanpa ORM)
- **Frontend:** HTML, CSS, & Vanilla JavaScript (tanpa framework)

## Aturan Desain UI
- Minimalis dengan tema warna **putih dan biru** yang bersih.
- Hindari desain generik yang berlebihan (*AI slop*).
- Utamakan keterbacaan potongan kode (*snippet*) dan berikan umpan balik yang jelas (status *loading*, "Copied!", pesan error).

## Gaya Kerja & Pembelajaran
- Jangan *overengineering*: tetap ikuti skema 1 tabel (`vault_items`) dan scope di `SPEC.md`.
- Saat membantu implementasi, **jangan langsung menulis semua kode sekaligus**. Kerjakan per task di `TASKS.md`, berikan penjelasan singkat tentang alasan di balik kodenya, lalu tunggu konfirmasi sebelum lanjut ke task berikutnya.