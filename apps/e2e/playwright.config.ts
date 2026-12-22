import { defineConfig } from "@playwright/test"

import { environment } from "./fixtures/Environment.ts"
import { previewOrigins } from "./fixtures/Origins.ts"

export default defineConfig({
  testDir: "specs",
  outputDir: "test-results",
  forbidOnly: environment.ci,
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure", baseURL: previewOrigins.console },
  reporter: "list"
})
