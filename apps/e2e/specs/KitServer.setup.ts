import { expect, test } from "@playwright/test"

import { kit, start } from "../fixtures/KitServer.ts"

// The cold start runs in the hook, so the test timeout covers only the check.
test.beforeAll(async () => {
  await start()
})

test("the UI kit catalog answers", async ({ request }) => {
  expect((await request.get(kit + "/controls.html")).ok()).toBe(true)
})
