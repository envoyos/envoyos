# The development stack runs this image three ways: `node dist/app.js` reads the declaration, `node dist/server/*.js`
# migrates and serves, and `pnpm exec vite` serves web/. `pnpm build:fixtures` bundles dist/ from workspace sources.
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /app
ENV CI=true
RUN npm install --global pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY dist ./dist
USER node
CMD ["node", "dist/server/Main.js"]
