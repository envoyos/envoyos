import { defineConfig } from "@playwright/test"
export default defineConfig({
  webServer: {
    command: "pnpm --filter @envoyos/uikit dev --port 4167",
    url: "http://localhost:4167/controls.html"
  },
  testDir: "specs",
  outputDir: "../../research/scratchpad/playwright",
  use: { ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  reporter: "list"
})
