# Bookmark & Snippet Vault

Aplikasi web lokal untuk menyimpan, mencari, dan mengelola bookmark serta potongan kode.

## Screenshot

<!-- Tambahkan screenshot aplikasi di sini. -->
<img width="1918" height="943" alt="image" src="https://github.com/user-attachments/assets/9f5edb0a-f0c2-450f-adf1-2751fddb6f91" />


## Fitur

- Simpan bookmark dan snippet dengan tag.
- Cari dan filter item.
- Buka bookmark atau salin snippet.
- Edit dan hapus item.

## Teknologi

Node.js, Express, PostgreSQL, HTML, CSS, dan vanilla JavaScript.

## Menjalankan secara lokal

**Persyaratan:** Node.js, npm, Docker, dan Python 3.

1. Dari direktori utama proyek, jalankan PostgreSQL:

   ```bash
   docker run --name postgres-dev \
     -e POSTGRES_PASSWORD=postgres \
     -e POSTGRES_DB=bookmark_vault \
     -p 5432:5432 \
     -d postgres
   ```

2. Buat tabel database:

   ```bash
   docker cp init.sql postgres-dev:/tmp/init.sql
   docker exec -i postgres-dev psql -U postgres -d bookmark_vault -f /tmp/init.sql
   ```

3. Buat file `backend/.env` dengan konfigurasi lokal berikut:

   ```dotenv
   PORT=3000
   PGHOST=localhost
   PGPORT=5432
   PGDATABASE=bookmark_vault
   PGUSER=postgres
   PGPASSWORD=postgres
   ```

4. Jalankan backend:

   ```bash
   cd backend
   npm install
   node src/server.js
   ```

5. Di terminal lain, dari direktori utama proyek, jalankan frontend:

   ```bash
   cd frontend
   python3 -m http.server 4173
   ```

Buka `http://localhost:4173`. API berjalan di `http://localhost:3000`.

Periksa backend dengan `curl http://localhost:3000/api/health`.

> Aplikasi ini untuk penggunaan lokal satu pengguna dan tidak memiliki autentikasi. Jangan paparkan ke internet; kredensial di atas hanya untuk development lokal.
