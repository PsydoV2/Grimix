# syntax=docker/dockerfile:1
#
# Grimix backend image. Build from the repository root (the pnpm workspace is needed):
#   docker build -f packages/server/Dockerfile -t grimix-server .
#
# Keep ALPINE_VERSION in sync with the Alpine release of node:<NODE_MAJOR>-alpine:
# the runtime stage runs the Node binary of that image on plain Alpine.
ARG NODE_MAJOR=24
ARG ALPINE_VERSION=3.25

# ---- Build: install the workspace, compile @grimix/shared + @grimix/server, deploy prod deps ----
FROM node:${NODE_MAJOR}-alpine${ALPINE_VERSION} AS build
ENV CI=true \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
# Installs the pnpm version pinned in package.json#packageManager.
RUN corepack enable
WORKDIR /repo

# Manifests first so the dependency layer stays cached while sources change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
# pnpm reads every entry of `patchedDependencies` (pnpm-workspace.yaml) even with --filter, so the
# patch files must exist although the server does not depend on the patched package.
COPY patches patches
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@grimix/server..."

COPY packages/shared packages/shared
COPY packages/server packages/server
RUN pnpm --filter "@grimix/server..." build

# Self-contained folder with dist/, package.json and production node_modules only
# (@grimix/shared is copied in with its dist/, dev dependencies are left out).
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm --filter @grimix/server deploy --prod /out

# ---- Node binary without debug info / static symbols (~18 MB smaller; .dynsym for native addons stays) ----
FROM node:${NODE_MAJOR}-alpine${ALPINE_VERSION} AS node-bin
RUN apk add --no-cache binutils && strip -o /node /usr/local/bin/node

# ---- Runtime: plain Alpine + libstdc++ + node + the deployed app ----
FROM alpine:${ALPINE_VERSION} AS runtime

LABEL org.opencontainers.image.title="grimix-server" \
      org.opencontainers.image.description="Grimix backend: issues challenges, exchanges solved challenges for one-time tokens and verifies them." \
      org.opencontainers.image.source="https://github.com/PsydoV2/Grimix" \
      org.opencontainers.image.url="https://github.com/PsydoV2/Grimix" \
      org.opencontainers.image.licenses="MIT"

# Same unprivileged user as the official Node images (uid/gid 1000).
RUN apk add --no-cache libstdc++ \
 && addgroup -g 1000 node \
 && adduser -u 1000 -G node -s /bin/sh -D node

COPY --from=node-bin /node /usr/local/bin/node

ENV NODE_ENV=production \
    PORT=3001

WORKDIR /app
# Files stay owned by root (read-only for the app); the process runs as `node`.
COPY --from=build /out/package.json ./package.json
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist

USER node
EXPOSE 3001

# No curl/wget needed: Node's built-in fetch.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# node handles SIGTERM/SIGINT itself (graceful shutdown in dist/server.js), so it can run as PID 1.
# docker-compose additionally sets `init: true` (tini) to reap zombies and forward signals.
STOPSIGNAL SIGTERM
CMD ["node", "dist/server.js"]
