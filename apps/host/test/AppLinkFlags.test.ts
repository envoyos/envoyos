/**
 * Tests the `--link` flag of `envoyos app install` and `update`.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { parseLink } from "../src/Main.ts"

it.effect("reads a link flag with its mode and refuses a malformed one", () =>
  Effect.gen(function*() {
    assert.deepInclude(yield* parseLink("notes:operation:note.create@1=ask"), {
      provider: "notes",
      kind: "operation",
      name: "note.create",
      version: 1,
      mode: "ask"
    })
    assert.deepInclude(yield* parseLink("contacts:references:*@0"), { kind: "references", name: "*", mode: "allow" })

    for (const text of [
      "notes:operation:create",
      "notes:job:create@1",
      "Notes:operation:create@1",
      "notes:operation:create@1=never"
    ]) {
      assert.deepInclude(yield* Effect.flip(parseLink(text)), { _tag: "HostUsage" }, text)
    }
  }))
