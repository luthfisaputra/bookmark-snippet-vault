FROM node:22-alpine

WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY backend/migrations ./migrations
COPY frontend /app/frontend

EXPOSE 3000

CMD ["sh", "-c", "./node_modules/.bin/node-pg-migrate up -m migrations && exec node src/server.js"]
