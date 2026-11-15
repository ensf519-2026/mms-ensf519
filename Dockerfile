# syntax=docker/dockerfile:1

# ---- build stage: prerender the SvelteKit app into plain HTML + assets ----
FROM oven/bun:1.2.21 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The static build materialises the demo dataset into an in-memory SQLite
# database (node:sqlite) and prerenders every route.
RUN npm run i18n:compile && ./node_modules/.bin/vite build

# ---- runtime stage: nginx serving the generated files ----
FROM nginx:alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
