# syntax=docker/dockerfile:1.7
# Workspace image for the local stack. api, web and landing all run from it with different
# commands (see docker-compose.yml), so the pnpm install happens once.

FROM node:24-alpine AS workspace
RUN apk add --no-cache libc6-compat && npm install -g pnpm@12.29.0
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 CI=true
WORKDIR /app

# Manifests first so dependency installs are cached across source changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/landing/package.json apps/landing/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .
# Typed ABIs + deployment records consumed by the apps.
RUN pnpm --filter @quicklend/contracts build

# End-to-end tests (docker compose --profile e2e). Browser deps come from the Playwright image.
FROM mcr.microsoft.com/playwright:v1.66.0-noble AS e2e
RUN npm install -g pnpm@12.29.0
ENV CI=true
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm-store-e2e,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @quicklend/web...
COPY . .
RUN pnpm --filter @quicklend/contracts build
CMD ["pnpm", "--filter", "@quicklend/web", "exec", "playwright", "test", "--reporter=list"]
