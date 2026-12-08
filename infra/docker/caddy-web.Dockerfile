# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@11.5.2 --activate

# Copy workspace manifests first for layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY packages/ ./packages/

RUN pnpm install --frozen-lockfile --ignore-scripts

# Copy frontend sources
COPY apps/web/ ./apps/web/
COPY apps/mobile/ ./apps/mobile/

# Build-time public environment variables for Web Portal (apps/web)
ARG VITE_API_BASE_URL
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT=443
ARG VITE_REVERB_SCHEME=https
ARG VITE_CLOUDINARY_CLOUD_NAME
ARG VITE_CLOUDINARY_UPLOAD_PRESET
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_FIREBASE_MEASUREMENT_ID

# Build-time public environment variables for Mobile iOS PWA (apps/mobile)
ARG EXPO_PUBLIC_API_BASE_URL
ARG EXPO_PUBLIC_REVERB_APP_KEY
ARG EXPO_PUBLIC_REVERB_HOST
ARG EXPO_PUBLIC_REVERB_PORT=443
ARG EXPO_PUBLIC_REVERB_SCHEME=https
ARG EXPO_PUBLIC_FIREBASE_API_KEY
ARG EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG EXPO_PUBLIC_FIREBASE_PROJECT_ID
ARG EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
ARG EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG EXPO_PUBLIC_FIREBASE_APP_ID
ARG EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID

ENV NODE_OPTIONS="--max-old-space-size=2048"

RUN pnpm --filter @stb/web build
RUN pnpm --filter @stb/mobile build:web

FROM caddy:2-alpine AS runtime

COPY --from=builder /workspace/apps/web/dist /srv/portal
COPY --from=builder /workspace/apps/mobile/dist /srv/app
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
