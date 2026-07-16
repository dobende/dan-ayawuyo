FROM node:20-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm

# Copy workspace configurations
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/frontend/package.json ./packages/frontend/

# Install build dependencies
RUN pnpm install --filter frontend --frozen-lockfile

# Copy frontend source files
COPY packages/frontend ./packages/frontend

# Build SvelteKit application. All server-side env vars are read via
# $env/dynamic/private (process.env at runtime), so none need to be present
# at build time — set them on the container/service instead.
# SvelteKit adapter-node creates standalone production server inside build/ directory
WORKDIR /app/packages/frontend
RUN pnpm run build

# Production image stage
FROM node:20-alpine AS runner
WORKDIR /app
RUN npm install -g pnpm

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/frontend/package.json ./packages/frontend/

# Install production dependencies only
RUN pnpm install --filter frontend --prod --frozen-lockfile

# Copy SvelteKit build folder and dependencies
COPY --from=builder /app/packages/frontend/build ./packages/frontend/build
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 3000
WORKDIR /app/packages/frontend
CMD ["node", "build/index.js"]
