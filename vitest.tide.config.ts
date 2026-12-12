import { defineConfig } from "vitest/config"
import database from "./vitest.database.config.ts"

export default defineConfig({
  resolve: database.resolve ?? {},
  test: {
    globalSetup: ["apps/server/test/setup/Tide.ts"],
    include: ["modules/tide/server/test/integration/**/*.test.ts"],
    maxWorkers: 4
  }
})
