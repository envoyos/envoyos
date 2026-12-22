import tailwindcss from "@tailwindcss/vite"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

const project = (name: string, include: Array<string>, exclude: Array<string> = []) => ({
  extends: true as const,
  test: {
    name,
    include,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/research/**",
      ...exclude
    ]
  }
})

export default defineConfig({
  ssr: { resolve: { conditions: ["workspace-source", "node", "development"] } },
  // DOM-environment tests, such as happy-dom ones, resolve through the client conditions and must read sources too.
  resolve: { conditions: ["workspace-source", "module", "browser", "development|production"] },
  test: {
    exclude: ["**/{node_modules,dist,research,coverage}/**", "**/test/{fixtures,setup}/**"],
    // Files in one worker share evaluated modules, which halves import time. Every project passes with files and
    // tests shuffled on one worker. The forks pool stays because the script tests change the working directory.
    isolate: false,
    projects: [
      project("scripts", [
        "scripts/test/**/*.test.ts",
        "apps/e2e/{fixtures,perf}/*.test.ts",
        "apps/uikit/src/test/unit/*.test.ts"
      ]),
      ...["unit", "integration", "e2e"].map((lane) =>
        project("server-" + lane, ["apps/server/test/" + lane + "/**/*.test.ts"])
      ),
      project(
        "packages",
        ["{packages,core}/**/test/**/*.test.{ts,tsx}"],
        [
          "packages/ui/test/browser/**",
          // These need the PostgreSQL clusters of `pnpm test:database`.
          "packages/runtime/test/database/**"
        ]
      ),
      // Kit components render in headless Chromium with the kit's Tailwind build, so tests can read real CSS,
      // focus and accessibility state.
      {
        extends: true as const,
        plugins: [tailwindcss()],
        resolve: { conditions: ["workspace-source", "browser", "module", "development|production"] },
        // Crawling every kit source up front bundles all their dependencies before the first test, so a test that
        // imports a component no other test used doesn't make Vite re-optimize and reload mid-run.
        optimizeDeps: { entries: ["packages/ui/test/browser/**/*.test.tsx", "packages/ui/src/**/*.tsx"] },
        test: {
          name: "ui-browser",
          include: ["packages/ui/test/browser/**/*.test.tsx"],
          setupFiles: ["packages/ui/test/browser/kit.css"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" as const }]
          }
        }
      },
      project("host", ["apps/host/test/**/*.test.ts"]),
      project("cli", ["apps/{cli,worker}/test/**/*.test.ts"]),
      project("apps", ["apps/{console,home,share}/test/**/*.test.{ts,tsx}"])
    ]
  }
})
