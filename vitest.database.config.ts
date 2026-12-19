import { availableParallelism } from "node:os"
import { defineConfig } from "vitest/config"

export default defineConfig({
  ssr: { resolve: { conditions: ["workspace-source", "node", "development"] } },
  test: {
    include: ["apps/server/test/database/*.test.ts"],
    globalSetup: ["apps/server/test/setup/Clusters.ts"],
    // Each worker owns one cluster; each file gets a fresh workspace database.
    maxWorkers: Math.min(4, availableParallelism())
  }
})
