# Build stage: compile all workspace packages with Node 22.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json tsconfig.base.json tsconfig.json ./
COPY packages ./packages
COPY games ./games
COPY services ./services
COPY scripts ./scripts
COPY apps ./apps
RUN npm install --workspaces --include-workspace-root --no-audit --no-fund \
  && npm run build

# Runtime stage: session service only.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/games ./games
COPY --from=build /app/services/session-service/dist ./services/session-service/dist
COPY --from=build /app/services/session-service/package.json ./services/session-service/package.json
EXPOSE 8940
CMD ["node", "services/session-service/dist/src/server.js"]