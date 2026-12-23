import { test } from "@playwright/test"

import { stop } from "../fixtures/KitServer.ts"

test("stop the UI kit catalog", () => {
  stop()
})
