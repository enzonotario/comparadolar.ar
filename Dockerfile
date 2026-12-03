# syntax=docker/dockerfile:1
# Multi-stage Bun image for Nuxt SSR on Coolify (NITRO_PRESET=bun).
# Use Debian slim (glibc) so @nuxt/image sharp matches the Nitro linux-x64 binary.

FROM oven/bun:1.3-slim AS deps
WORKDIR /app

COPY package.json bun.lock bunfig.toml pnpm-workspace.yaml ./
COPY docs/package.json ./docs/
COPY packages/cli/package.json ./packages/cli/

RUN bun install --frozen-lockfile

FROM deps AS build
WORKDIR /app
COPY . .

ENV NODE_ENV=production
ENV NITRO_PRESET=bun
ENV HOST=0.0.0.0
ENV PORT=3000

# Invoke steps with Bun (package.json scripts still use pnpm for CF Pages).
# Nitro traces @takumi-rs/core into .output but drops its optional platform
# binding, so /_og/* 500s with "Cannot find module '@takumi-rs/core-linux-x64-gnu'".
# Bun may also skip linking that optional dep under node_modules/@takumi-rs/.
RUN bun run pwa:version \
  && bun run --cwd docs docs:build \
  && bunx --bun nuxi build \
  && mkdir -p .output/server/node_modules/@takumi-rs \
  && TAKUMI_NATIVE="$(find node_modules -type d -name 'core-linux-x64-gnu' 2>/dev/null | head -n1)" \
  && if [ -z "$TAKUMI_NATIVE" ]; then \
       TAKUMI_VER="$(node -p "require('./node_modules/@takumi-rs/core/package.json').version")"; \
       bun add --no-save "@takumi-rs/core-linux-x64-gnu@${TAKUMI_VER}"; \
       TAKUMI_NATIVE="node_modules/@takumi-rs/core-linux-x64-gnu"; \
     fi \
  && test -d "$TAKUMI_NATIVE" \
  && cp -a "$TAKUMI_NATIVE" .output/server/node_modules/@takumi-rs/core-linux-x64-gnu

FROM oven/bun:1.3-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV NITRO_PRESET=bun
ENV HOST=0.0.0.0
ENV PORT=3000

# curl: Coolify healthchecks require curl/wget in the image.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/.output ./.output
COPY --from=build /app/package.json ./package.json

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=5 \
  CMD curl -fsS http://127.0.0.1:3000/ >/dev/null || exit 1

CMD ["bun", "run", ".output/server/index.mjs"]
