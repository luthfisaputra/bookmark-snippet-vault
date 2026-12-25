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

**Backend**

[![Node.js](https://img.shields.io/badge/Node.js-runtime-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express.js-framework-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**Frontend**

[![HTML5](https://img.shields.io/badge/HTML5-markup-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-styling-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/docs/Web/CSS)
[![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-frontend-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)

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
