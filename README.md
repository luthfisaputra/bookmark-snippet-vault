# Bookmark & Snippet Vault

Aplikasi web lokal untuk menyimpan bookmark URL dan potongan kode.

## Persyaratan

- Node.js dan npm
- Docker
- Browser modern

## Instalasi

1. Jalankan PostgreSQL:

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

3. Install dependency backend:

```bash
cd backend
npm install
```

Konfigurasi koneksi backend tersedia di `backend/.env`:

```dotenv
PORT=3000
PGHOST=localhost
PGPORT=5432
PGDATABASE=bookmark_vault
PGUSER=postgres
PGPASSWORD=postgres
```

## Menjalankan

Terminal 1, jalankan backend:

```bash
cd backend
node src/server.js
```

Terminal 2, jalankan frontend:

```bash
cd frontend
python3 -m http.server 4173
```

Buka `http://localhost:4173`. API tersedia di `http://localhost:3000`.

Untuk memeriksa backend:

```bash
curl http://localhost:3000/api/health
```
