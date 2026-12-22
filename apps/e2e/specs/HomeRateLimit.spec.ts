import { expect } from "@playwright/test"

import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

const home = origins.api.replace("api.", "")

// The identity limits are 30 attempts a minute per client and cannot be lowered for one test, and exhausting them
// would refuse every other spec from this machine. So the spec answers the ceremony itself, with the bodies the
// server sends.
policyTest("Home tells a limited or busy sign-in apart from a refused one", async ({ page }) => {
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  let answer: { status: number; json: object; headers?: Record<string, string> } = {
    status: 429,
    json: { _tag: "RateLimited", retryAfter: 60 },
    headers: { "retry-after": "60" }
  }
  await page.route("**/identity/begin", (route) => route.fulfill(answer))

  await page.goto(home + "/auth?preview=off")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Recover access").click()
  const recovery = page.getByLabel("Recovery code", { exact: true })
  // A well-formed code: the form refuses a malformed one before it sends anything.
  const code = "test-recovery-code-".padEnd(43, "0")
  await recovery.fill(code)
  const status = page.locator("#status")

  await page.locator("[data-mode=recover]").click()
  await expect(status).toHaveText("Too many attempts. Wait a minute, then try again.")
  await expect(recovery).toHaveValue(code)

  answer = { status: 503, json: { _tag: "Unavailable" }, headers: { "retry-after": "1" } }
  await page.locator("[data-mode=recover]").click()
  await expect(status).toHaveText("The workspace is busy right now. Try again in a moment.")

  answer = { status: 403, json: { _tag: "Forbidden" } }
  await page.locator("[data-mode=recover]").click()
  await expect(status).toContainText("Couldn’t verify your identity")
})
