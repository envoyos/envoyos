import { defineConfig } from "vitest/config"

const project = (name: string, include: Array<string>) => ({
  extends: true as const,
  test: {
    name,
    include,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/research/**"
    ]
  }
})

export default defineConfig({
  ssr: { resolve: { conditions: ["workspace-source", "node", "development"] } },
  test: {
    exclude: ["**/{node_modules,dist,research,coverage}/**", "**/test/{fixtures,setup}/**"],
    // Files in one worker share evaluated modules, which halves import time. Every project passes with files and
    // tests shuffled on one worker. The forks pool stays because the script tests change the working directory.
    isolate: false,
    projects: [
      project("scripts", ["scripts/test/**/*.test.ts", "apps/e2e/perf/*.test.ts"]),
      ...["unit", "integration", "e2e"].map((lane) =>
        project("server-" + lane, ["apps/server/test/" + lane + "/**/*.test.ts"])
      ),
      project("packages", ["{packages,core}/**/test/**/*.test.{ts,tsx}"]),
      project("host", ["apps/host/test/**/*.test.ts"]),
      project("worker", ["apps/worker/test/**/*.test.ts"]),
      project("apps", ["apps/{console,home,share,cli}/test/**/*.test.{ts,tsx}"])
    ]
  }
})
