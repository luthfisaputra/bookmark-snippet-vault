#!/bin/sh
set -eu

attempt=0
echo "Menunggu PostgreSQL siap..."
until node -e '
  const { Client } = require("pg");
  const client = new Client({ connectionTimeoutMillis: 1000 });
  client.connect()
    .then(() => client.end())
    .then(() => process.exit(0), () => process.exit(1));
'; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 60 ]; then
    echo "PostgreSQL belum siap setelah 120 detik." >&2
    exit 1
  fi
  sleep 1
done

npm run migrate:up:to-005
node scripts/bootstrap-admin.js
npm run migrate:up

exec node src/server.js
