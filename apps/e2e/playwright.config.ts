import { defineConfig } from "@playwright/test"

import { environment } from "./fixtures/Environment.ts"
import { previewOrigins } from "./fixtures/Origins.ts"

const kit = "UiKit.spec.ts"

export default defineConfig({
  testDir: "specs",
  outputDir: "test-results",
  forbidOnly: environment.ci,
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  reporter: "list",
  projects: [
    {
      name: "kit",
      testMatch: kit,
      webServer: {
        command: "pnpm --filter @envoyos/uikit dev --port 4167",
        url: "http://localhost:4167/controls.html",
        // A catalog server left running from an earlier local run serves the same pages, so a rerun skips the start-up.
        reuseExistingServer: !environment.ci
      }
    },
    {
      name: "system",
      testIgnore: kit,
      use: { baseURL: previewOrigins.console }
    }
  ]
})
