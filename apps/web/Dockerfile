FROM node:26.14.0-bookworm-slim
RUN corepack enable && corepack prepare pnpm@12.28.0 --activate
WORKDIR /app
ARG API_INTERNAL_URL=http://api:4000
ARG JWT_ACCESS_SECRET=dev-only-secret-change-me-please-32
ARG COOKIE_SECURE=false
ENV API_INTERNAL_URL=$API_INTERNAL_URL
ENV JWT_ACCESS_SECRET=$JWT_ACCESS_SECRET
ENV COOKIE_SECURE=$COOKIE_SECURE
COPY . .
RUN pnpm install --frozen-lockfile \
  && pnpm --filter @texthub/shared build \
  && pnpm --filter @texthub/web build
EXPOSE 3000
CMD ["pnpm", "--filter", "@texthub/web", "start"]
