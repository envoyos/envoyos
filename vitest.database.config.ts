import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: [{
      find: /^@envoyos\/database\/(.+)$/,
      replacement: fileURLToPath(new URL("./core/database/src/$1.ts", import.meta.url))
    }],
    conditions: ["envoyos-source", "node", "development"]
  },
  test: { include: ["apps/server/test/database/*.test.ts"] }
})
