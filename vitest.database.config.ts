import { availableParallelism } from "node:os"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: [{
      find:
        /^@envoyos\/(database|identity|sharing|storage|cache|settings|search|workflows|events|notifications|integrations|ai|agents|mcp|recovery|telemetry)\/(.+)$/,
      replacement: fileURLToPath(new URL("./core/$1/src/$2.ts", import.meta.url))
    }],
    conditions: ["workspace-source", "node", "development"]
  },
  test: {
    include: ["apps/server/test/database/*.test.ts"],
    // Each file boots an isolated PostgreSQL cluster with its own migrations.
    maxWorkers: Math.min(4, availableParallelism())
  }
})
