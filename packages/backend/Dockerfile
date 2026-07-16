FROM node:20-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm

# Copy workspace configurations
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/backend/package.json ./packages/backend/

# Install dependencies (only backend dependencies needed for building)
RUN pnpm install --filter backend --frozen-lockfile

# Copy backend codebase
COPY packages/backend ./packages/backend

# Generate Prisma client and compile TypeScript
WORKDIR /app/packages/backend
RUN npx prisma generate
RUN pnpm run build

# Production image stage
FROM node:20-alpine AS runner
WORKDIR /app
RUN npm install -g pnpm

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/backend/package.json ./packages/backend/

# Install production dependencies only
RUN pnpm install --filter backend --prod --frozen-lockfile

# Copy build artifacts and generated Prisma client
COPY --from=builder /app/packages/backend/dist ./packages/backend/dist
COPY --from=builder /app/packages/backend/prisma ./packages/backend/prisma
# prisma.config.ts (not just the prisma/ folder) is required at runtime by
# `prisma migrate deploy` — it's the only place Prisma 7 reads the
# datasource URL from for CLI commands (schema.prisma can no longer hold it).
COPY --from=builder /app/packages/backend/prisma.config.ts ./packages/backend/prisma.config.ts
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 3000
WORKDIR /app/packages/backend
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
