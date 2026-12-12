import { defineConfig } from "@playwright/test"
export default defineConfig({
  testDir: "specs",
  outputDir: "../../research/scratchpad/playwright",
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  reporter: "list"
})
