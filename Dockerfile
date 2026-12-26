FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/ui-engine/package.json packages/ui-engine/
COPY plugins/sync-server/package.json plugins/sync-server/
COPY plugins/sync-git/package.json plugins/sync-git/
COPY plugins/sync-webdav/package.json plugins/sync-webdav/
COPY plugins/sync-obsidian/package.json plugins/sync-obsidian/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/desktop/package.json apps/desktop/

RUN npm install --ignore-scripts

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache git

ENV NODE_ENV=production
ENV FORMA_HOST=::
ENV FORMA_PORT=8787
ENV FORMA_DATA_DIR=/app/data/workspace

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/plugins ./plugins
COPY --from=builder /app/apps/server/package.json ./apps/server/
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist

VOLUME ["/app/data"]
EXPOSE 8787

CMD ["node", "apps/server/dist/index.js"]
