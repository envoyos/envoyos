import { availableParallelism } from "node:os"
import { defineConfig } from "vitest/config"

export default defineConfig({
  ssr: { resolve: { conditions: ["workspace-source", "node", "development"] } },
  // Vitest loads the global setup in its own environment, which ignores the ssr conditions and would need dist/.
  environments: { __vitest__: { resolve: { conditions: ["workspace-source", "node", "development"] } } },
  test: {
    include: ["apps/server/test/database/*.test.ts", "packages/runtime/test/database/*.test.ts"],
    globalSetup: ["apps/server/test/setup/Clusters.ts"],
    // Each worker owns one cluster; each file gets a fresh workspace database.
    maxWorkers: Math.min(4, availableParallelism()),
    // Files share evaluated modules. Each file still gets its own database, and the suite passes with files shuffled
    // on one worker.
    isolate: false
  }
})
