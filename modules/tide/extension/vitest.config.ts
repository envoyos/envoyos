import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["test/unit/**/*.test.{ts,tsx}"] } },
      {
        resolve: { conditions: ["workspace-source", "browser", "module", "development|production"] },
        optimizeDeps: { entries: ["test/browser/**/*.test.{ts,tsx}"] },
        test: {
          name: "browser",
          include: ["test/browser/**/*.test.{ts,tsx}"],
          browser: { enabled: true, provider: playwright(), headless: true, instances: [{ browser: "chromium" }] }
        }
      }
    ]
  }
})
