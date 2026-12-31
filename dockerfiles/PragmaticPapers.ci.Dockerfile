# Dockerfile for Pragmatic Papers images built in GitHub Actions
#
# PragmaticPapers.Dockerfile is built by Coolify on its own build server, which can
# reach the database: it copies and migrates the deployment's database while building,
# and prerenders from it. This one builds on a GitHub runner, which never gets a route
# to our database or its password. So:
#
#   - `next build` runs against a throwaway Postgres the workflow starts next to the
#     build (DATABASE_URI is a build arg pointing at it, not a secret).
#   - The database work moves to container start (start.sh, BUILT_WITHOUT_DATABASE):
#     name and copy the preview's database, drop closed PRs' copies, and migrate
#     (Payload's prodMigrations, when it starts).
#   - start.sh then throws away what the build prerendered from the empty database
#     (/next/revalidate-all), so every route renders from the real one.
#
# The same file builds staging's and production's images when deploy-image.yml is
# switched on for them (BUILD_ENV=staging or production), which their Coolify apps pull
# through dockerfiles/ghcr/: start.sh skips the preview steps there, and Payload
# migrates their own database when it starts.
#
# It stays a separate file while Coolify can still build staging and production from the
# other one (the fallback): Coolify injects its variables into every RUN that has no
# secret mount of its own, so the explicit mounts below would strip the rest of its
# variables there.
#
# Build (see .github/actions/build-app-image, which playwright.yml's image job and
# deploy-image.yml run):
#   docker buildx build -f dockerfiles/PragmaticPapers.ci.Dockerfile --network host \
#     --secret id=GH_FONT_READ,env=GH_FONT_READ --build-arg DATABASE_URI=... \
#     --build-arg PACKAGE_MANAGER="$(jq -r .packageManager package.json)" \
#     [--build-arg NODE_REGISTRY=ghcr.io/digitalgroundgame] .
ARG NODE_VERSION=24.22.3
# Where Docker Hub's official node image comes from. Docker Hub rate-limits anonymous
# pulls by address, and so does Amazon ECR Public's mirror of it, the default here;
# GitHub's shared runners run out of both. build-app-image passes the GHCR copy
# ci-images.yml keeps (ghcr.io/digitalgroundgame), pulled logged in, whenever it exists,
# and Google's Docker Hub mirror (mirror.gcr.io/library) otherwise.
ARG NODE_REGISTRY=public.ecr.aws/docker/library

# ============================================
# Base stage - setup pnpm and environment
# ============================================
FROM ${NODE_REGISTRY}/node:${NODE_VERSION}-alpine AS base
RUN apk add --no-cache libc6-compat

ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH"

# package.json's packageManager (pnpm@x.y.z), which build-app-image reads. Not a
# bind mount of package.json: its contents would join this layer's cache key, and
# editing any field would rebuild every dependency layer after it.
ARG PACKAGE_MANAGER
RUN test -n "$PACKAGE_MANAGER" || { echo "Pass --build-arg PACKAGE_MANAGER=<package.json's packageManager>" >&2; exit 1; } \
    && corepack enable \
    && corepack prepare "$PACKAGE_MANAGER" --activate

WORKDIR /app

# ============================================
# Builder stage - install deps and build
# ============================================
FROM base AS builder
RUN apk add --no-cache git

COPY pnpm-lock.yaml .npmrc pnpm-workspace.yaml ./

# GH_FONT_READ authenticates the @digitalgroundgame registry in .npmrc.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    --mount=type=secret,id=GH_FONT_READ,env=GH_FONT_READ \
    pnpm fetch --store-dir /pnpm/store

COPY package.json ./
COPY scripts/install-fonts.ts scripts/is-main.ts scripts/ansi.mjs scripts/Inter-Bold.woff2 scripts/setup-git.mjs ./scripts/

# A deploy must ship the real FKScreamer (see PragmaticPapers.Dockerfile).
ENV FONTS_REQUIRED=true

RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    --mount=type=secret,id=GH_FONT_READ,env=GH_FONT_READ \
    HUSKY=0 CI=true pnpm install --frozen-lockfile --offline --store-dir /pnpm/store

COPY . .

# None of these is a secret: DATABASE_URI points at the workflow's throwaway database.
# The deployment's real values come from Coolify at runtime. BUILD_ENV is the exception,
# set per image: next.config.ts reads it while building.
ARG DATABASE_URI
ARG BUILD_ENV=preview
ARG COOLIFY_FQDN=
ARG SOURCE_COMMIT=
ARG USE_LOCAL_STORAGE=true
ARG SERVER_URL

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_ADAPTER=postgres \
    BUILD_ENV=${BUILD_ENV} \
    COOLIFY_FQDN=${COOLIFY_FQDN} \
    USE_LOCAL_STORAGE=${USE_LOCAL_STORAGE} \
    SERVER_URL=${SERVER_URL}

# Migrate the throwaway database first: the build reads the schema, and Payload's
# prodMigrations stays off here, so parallel prerender workers never race to apply them.
# A fresh runner has no Turbopack cache to go corrupt, so this skips build-next.sh.
# SKIP_BUILD_TYPE_CHECK: CI's Static checks run `next typegen` and `tsc` on every commit
# this image is built from, so next build doesn't type-check a second time.
# PAYLOAD_SECRET only has to exist for the build; the deployment's real one comes from
# Coolify at runtime. It's set here rather than as an ARG, which Docker's
# SecretsUsedInArgOrEnv check flags whatever the value.
# SENTRY_AUTH_TOKEN, passed only for staging and production, uploads the source maps;
# without it the Sentry plugin skips the upload quietly.
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN,env=SENTRY_AUTH_TOKEN \
    export PAYLOAD_SECRET=build-only && \
    echo "--- PHASE: MIGRATING THE BUILD DATABASE ---" && \
    pnpm payload migrate && \
    echo "--- PHASE: BUILDING NEXT.JS ---" && \
    SENTRY_RELEASE="${SOURCE_COMMIT}" SKIP_BUILD_TYPE_CHECK=true pnpm build && \
    echo "--- COMPLETED: BUILDING NEXT.JS ---"

# The migrations this image ships, for copy-database.sh to spot a preview database that ran
# one a later commit renamed or rebuilt.
RUN find src/migrations -maxdepth 1 -name '2*.ts' -exec basename {} .ts \; | sort > migration_names

# ============================================
# Runner stage - minimal production runtime
# ============================================
FROM ${NODE_REGISTRY}/node:${NODE_VERSION}-alpine AS runner
WORKDIR /app

ARG BUILD_ENV=preview
ARG SOURCE_COMMIT=

# BUILT_WITHOUT_DATABASE switches on the start-time database work in start.sh and
# Payload's prodMigrations (src/payload.config.ts). IMAGE_COMMIT lets copy-database.sh
# tell a new image from a restart, so FORCE_DATABASE_COPY copies once per image. Not
# SOURCE_COMMIT: Coolify sets that to HEAD on the container, overriding the image's.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0" \
    BUILD_ENV=${BUILD_ENV} \
    BUILT_WITHOUT_DATABASE=true \
    IMAGE_COMMIT=${SOURCE_COMMIT}

# The PostgreSQL client for copy-database.sh, now run here rather than while building.
# Pinned to the server's major version, as in PragmaticPapers.Dockerfile's builder:
# its pg_dump fallback refuses any other. fontconfig and the site's fonts are for the
# text sharp draws on a map's picture, as in PragmaticPapers.Dockerfile's runner.
RUN apk add --no-cache dumb-init libc6-compat postgresql17-client fontconfig \
    && addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs
COPY --from=builder /app/node_modules/geist/dist/fonts/geist-sans/Geist-Variable.ttf \
    /app/node_modules/@expo-google-fonts/libertinus-serif/400Regular/LibertinusSerif_400Regular.ttf \
    /app/node_modules/@expo-google-fonts/libertinus-serif/700Bold/LibertinusSerif_700Bold.ttf \
    /usr/share/fonts/site/

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

RUN mkdir -p public/media \
    && chown nextjs:nodejs public/media \
    && chmod 755 public/media

# start.sh finds the others next to itself. The cleanup script runs under Node 24's
# type stripping and loads `pg` from the standalone node_modules.
COPY --from=builder --chown=nextjs:nodejs --chmod=755 \
    /app/dockerfiles/scripts/start.sh \
    /app/dockerfiles/scripts/database-uri.sh \
    /app/dockerfiles/scripts/modify-database-uri.sh \
    /app/dockerfiles/scripts/copy-database.sh \
    /app/dockerfiles/scripts/drop-closed-preview-databases.ts \
    ./
COPY --from=builder --chown=nextjs:nodejs /app/migration_names ./

USER nextjs
EXPOSE 3000

# As in PragmaticPapers.Dockerfile. Healthy also means migrated: the first request
# starts Payload, which applies pending migrations before it answers. The start
# period covers a preview's first boot, which copies staging first.
HEALTHCHECK --interval=30s --timeout=5s --start-period=300s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-3000}/api/users/me" || exit 1
ENTRYPOINT ["dumb-init", "--"]
CMD ["./start.sh"]
