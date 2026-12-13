import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

const project = (name: string, include: Array<string>) => ({
  extends: true as const,
  test: {
    name,
    include,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/research/**",
      "modules/tide/{ui,extension}/test/browser/**",
      "modules/tide/server/test/integration/**"
    ]
  }
})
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
