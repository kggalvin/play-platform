# Build stage: compile workspace libs then the shell (static bundle).
FROM node:22-slim AS build
WORKDIR /app
# Asset base. The platform's own virtual host serves the shell at root; set
# /play-platform/ to build for the legacy path mount instead.
ARG VITE_BASE=/
ENV VITE_BASE=${VITE_BASE}
COPY package.json tsconfig.base.json tsconfig.json ./
COPY packages ./packages
COPY games ./games
COPY apps ./apps
COPY services ./services
COPY scripts ./scripts
COPY vendor/gamebrain/sherlock-hums ./vendor/gamebrain/sherlock-hums
COPY vendor/gamebrain/playtest ./vendor/gamebrain/playtest
COPY vendor/gamebrain/graphogram ./vendor/gamebrain/graphogram
RUN npm install --workspaces --include-workspace-root --no-audit --no-fund \
  && npm run build -w @play-platform/contracts -w @play-platform/game-sdk \
  && npm run build:games \
  && npm run build -w apps/browser-shell

# Runtime stage: nginx serving the static shell.
FROM nginx:1.27-alpine
COPY --from=build /app/apps/browser-shell/dist /usr/share/nginx/html
COPY apps/browser-shell/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80