import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["{scripts,apps,packages,core,modules}/**/test/**/*.test.{ts,tsx}"],
    exclude: ["**/{node_modules,dist,research,coverage}/**"]
  }
})
