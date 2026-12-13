# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsup.config.ts ./
COPY src ./src
RUN pnpm build \
  && pnpm deploy --legacy --prod /prod \
  && cp -r dist /prod/dist

FROM node:22-alpine
ENV NODE_ENV=production \
  PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /prod ./
RUN mkdir -p /data/cache && chown node:node /data/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" > /dev/null || exit 1
CMD ["node", "dist/cli.js", "--http"]
