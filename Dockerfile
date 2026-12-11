# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
WORKDIR /app

FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/db/package.json packages/db/package.json
COPY apps/bot/package.json apps/bot/package.json
COPY apps/web/package.json apps/web/package.json

# Mount .npmrc as a BuildKit secret so the GitHub Packages token is never saved in image layers.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm ci --no-audit --no-fund

FROM deps AS builder
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

ENV NEXT_TELEMETRY_DISABLED=1

ARG NEXT_PUBLIC_APP_URL=""
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID=""
ARG NEXT_PUBLIC_LOGO_PATH=""
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_GA_MEASUREMENT_ID=${NEXT_PUBLIC_GA_MEASUREMENT_ID} \
    NEXT_PUBLIC_LOGO_PATH=${NEXT_PUBLIC_LOGO_PATH}

RUN npm run web:build

FROM base AS runtime-base
ENV NODE_ENV=production \
    SQLITE_PATH=/app/data/candystats.db

RUN mkdir -p /app/data && chown -R node:node /app/data

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json /app/tsconfig.base.json ./
COPY --from=builder --chown=node:node /app/packages ./packages

FROM runtime-base AS bot
COPY --from=builder --chown=node:node /app/apps/bot ./apps/bot
USER node
CMD ["/app/node_modules/.bin/tsx", "--tsconfig", "/app/apps/bot/tsconfig.json", "apps/bot/src/index.ts"]

FROM runtime-base AS web
COPY --from=builder --chown=node:node /app/apps/web ./apps/web
ENV PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
USER node
WORKDIR /app/apps/web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["/app/node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
