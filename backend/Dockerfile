FROM node:22-alpine AS dependencies

WORKDIR /app/backend

RUN apk add --no-cache python3 make g++
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app/backend

RUN apk add --no-cache libstdc++

COPY --from=dependencies --chown=node:node /app/backend/node_modules ./node_modules
COPY --chown=node:node backend/package.json backend/package-lock.json ./
COPY --chown=node:node backend/src ./src
COPY --chown=node:node backend/migrations ./migrations
COPY --chown=node:node backend/scripts ./scripts
COPY --chown=node:node --chmod=755 backend/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --chown=node:node frontend /app/frontend

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((response) => process.exit(response.status === 200 ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
