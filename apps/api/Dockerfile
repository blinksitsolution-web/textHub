FROM node:26.14.0-bookworm-slim
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.28.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile \
  && pnpm --filter @texthub/shared build \
  && pnpm --filter @texthub/api exec prisma generate \
  && pnpm --filter @texthub/api build
EXPOSE 4000
WORKDIR /app/apps/api
CMD ["sh", "-c", "i=0; until pnpm exec prisma migrate deploy; do i=$((i+1)); if [ \"$i\" -ge 30 ]; then exit 1; fi; sleep 2; done; pnpm exec tsx prisma/seed.ts && node dist/main.js"]
