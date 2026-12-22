import { defineConfig } from "@playwright/test"
export default defineConfig({
  webServer: {
    command: "pnpm --filter @envoyos/uikit dev --port 4167",
    url: "http://localhost:4167/controls.html",
    // A catalog server left running from an earlier run serves the same pages, so a rerun skips the start-up.
    reuseExistingServer: true
  },
  testDir: "specs",
  outputDir: "../../research/scratchpad/playwright",
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  reporter: "list"
})
