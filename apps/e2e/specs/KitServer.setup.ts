import { test } from "@playwright/test"

import { start } from "../fixtures/KitServer.ts"

test("start the UI kit catalog", async () => {
  await start()
})
