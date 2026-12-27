/**
 * Tests that a failed wallpaper download names its cause.
 */
import { assert, it } from "@effect/vitest"

import { downloadFailure } from "../src/features/wallpapers/model/download.ts"

it("tells a missing wallpaper, a blocked request and a lost connection apart", () => {
  assert.match(downloadFailure(404, true, "wallpaper"), /isn’t available yet/)
  assert.match(downloadFailure(503, true, "wallpaper"), /isn’t answering/)
  assert.match(downloadFailure(undefined, true, "wallpaper"), /blocking/)
  assert.match(downloadFailure(undefined, false, "wallpaper"), /offline/)
})
