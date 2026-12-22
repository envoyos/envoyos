import { assert, it } from "@effect/vitest"

import { readInstallation } from "../src/Branding.tsx"

it("malformed embedded metadata leaves the app without branding instead of failing to load", () => {
  assert.isUndefined(readInstallation("{\"origins\":"))
  assert.isUndefined(readInstallation("{\"origins\":{}}"))
})
