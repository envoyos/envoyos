import { defineConfig } from "@playwright/test"

import { environment } from "./fixtures/Environment.ts"
import { previewOrigins } from "./fixtures/Origins.ts"

const identity = "Identity.spec.ts"
const kit = "UiKit.spec.ts"

export default defineConfig({
  testDir: "specs",
  outputDir: "test-results",
  forbidOnly: environment.ci,
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure", baseURL: previewOrigins.console },
  reporter: "list",
  // Playwright hands out work in project order. The identity journeys run one after another from the fresh install's
  // only bootstrap, so they start first and the parallel preview files fill the other workers around them.
  projects: [
    { name: "identity", testMatch: identity },
    // The kit catalog needs no stack, so CI runs it in its own job.
    { name: "kit", testMatch: kit },
    { name: "system", testIgnore: [identity, kit] }
  ]
})
