# syntax=docker/dockerfile:1

FROM oven/bun:1.4.4 AS deps
WORKDIR /app

COPY package.json bun.lock ./
COPY apps/admin/package.json apps/admin/package.json
COPY apps/platform/package.json apps/platform/package.json
COPY packages/config-eslint/package.json packages/config-eslint/package.json
COPY packages/form-schema/package.json packages/form-schema/package.json
COPY packages/db/package.json packages/db/package.json
RUN bun install --frozen-lockfile --ignore-scripts

FROM node:24.22.2-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS node
FROM deps AS build
COPY --from=node /usr/local/bin/node /usr/local/bin/node

ARG APP
ARG APP_ORIGIN
ARG PUBLIC_ACME
ARG PUBLIC_BASE_PATH
ARG PUBLIC_PLATFORM_URL
ARG PUBLIC_USER_BIRTHDAY
ARG PUBLIC_USER_COUNTRY
ARG PUBLIC_USER_DEPARTMENT
ARG PUBLIC_USER_OCCUPATION

ENV NODE_ENV=production \
	APP_ORIGIN=${APP_ORIGIN} \
	PUBLIC_ACME=${PUBLIC_ACME} \
	PUBLIC_BASE_PATH=${PUBLIC_BASE_PATH} \
	PUBLIC_PLATFORM_URL=${PUBLIC_PLATFORM_URL} \
	PUBLIC_USER_BIRTHDAY=${PUBLIC_USER_BIRTHDAY} \
	PUBLIC_USER_COUNTRY=${PUBLIC_USER_COUNTRY} \
	PUBLIC_USER_DEPARTMENT=${PUBLIC_USER_DEPARTMENT} \
	PUBLIC_USER_OCCUPATION=${PUBLIC_USER_OCCUPATION}

COPY . .
RUN case "${APP}" in \
	admin|platform) cd "apps/${APP}" && node ../../node_modules/vite/bin/vite.js build ;; \
	*) echo "Unsupported APP: ${APP}" >&2; exit 1 ;; \
	esac
RUN bun build --target=node --packages=external --entry-naming '[name].mjs' \
	--outdir /app/packages/db packages/db/migrate.ts packages/db/bootstrap.ts

FROM node AS runner
WORKDIR /app

ARG APP
ENV NODE_ENV=production \
	HOST=0.0.0.0 \
	PORT=3000

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/${APP}/build ./build
COPY --from=build /app/packages/db ./packages/db
COPY --from=build /app/apps/${APP}/package.json ./package.json

EXPOSE 3000
CMD ["node", "build/index.js"]
