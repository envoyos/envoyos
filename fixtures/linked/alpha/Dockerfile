# The development stack runs this image three ways: `node dist/app.js` reads the declaration, `node dist/server/*.js`
# migrates and serves, and `pnpm exec vite` serves web/. `pnpm build:fixtures` bundles dist/ from workspace sources.
FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS build
WORKDIR /app
ENV CI=true
RUN npm install --global pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY dist ./dist
USER node
CMD ["node", "dist/server/Main.js"]
