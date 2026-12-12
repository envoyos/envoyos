import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { conditions: ["envoyos-source", "node", "development"] },
  test: {
    include: ["{scripts,apps,packages,core,modules}/**/test/**/*.test.{ts,tsx}"],
    exclude: ["**/{node_modules,dist,research,coverage}/**"]
  }
})
