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

# Runtime stage: MCP gateway only.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/games ./games
COPY --from=build /app/services/mcp-gateway/dist ./services/mcp-gateway/dist
COPY --from=build /app/services/mcp-gateway/package.json ./services/mcp-gateway/package.json
EXPOSE 8942
CMD ["node", "services/mcp-gateway/dist/src/main.js"]