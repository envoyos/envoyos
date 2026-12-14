import { availableParallelism } from "node:os"
import { defineConfig } from "vitest/config"

export default defineConfig({
  ssr: { resolve: { conditions: ["workspace-source", "node", "development"] } },
  test: {
    include: ["apps/server/test/database/*.test.ts"],
    // Each file boots an isolated PostgreSQL cluster with its own migrations.
    maxWorkers: Math.min(4, availableParallelism())
  }
})
