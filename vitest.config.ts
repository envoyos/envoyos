import { defineConfig } from "vitest/config"

const project = (name: string, include: Array<string>) => ({
  extends: true as const,
  test: { name, include }
})
export default defineConfig({
  resolve: { conditions: ["envoyos-source", "node", "development"] },
  test: {
    exclude: ["**/{node_modules,dist,research,coverage}/**", "**/test/{fixtures,setup}/**"],
    projects: [
      project("scripts", ["scripts/test/**/*.test.ts"]),
      ...["unit", "integration", "e2e"].map((lane) =>
        project("server-" + lane, ["apps/server/test/" + lane + "/**/*.test.ts"])
      ),
      project("packages", ["{packages,core,modules}/**/test/**/*.test.{ts,tsx}"])
    ]
  }
})
