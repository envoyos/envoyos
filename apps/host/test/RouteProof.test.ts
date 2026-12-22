/**
 * Managed app labels, which must never match setup routes or other sites.
 */
import { assert, it } from "@effect/vitest"

import { managedLabel } from "../src/RouteProof.ts"
import { addresses } from "../src/Setup.ts"

it("keeps managed app addresses separate from setup routes and other sites", () => {
  const domain = "example.org"
  assert.strictEqual(managedLabel(domain, "https://notes.example.org"), "notes")
  for (const hostname of [
    ...addresses(domain, false),
    ...addresses(domain, true),
    "a.b.example.org",
    "notes.example.org.other",
    "uikit.example.org",
    "notes.example.org:443",
    "notes.example.org/wrong"
  ]) {
    assert.isUndefined(managedLabel(domain, "https://" + hostname))
  }
  assert.isUndefined(managedLabel(domain, "http://notes.example.org"))
})
