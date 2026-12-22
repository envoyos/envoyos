/**
 * The owner's decision to replace an installation from a recovery point.
 */
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"

import { authorizeRecovery } from "../src/Replacement.ts"

it.effect("requires an approved point, fencing, the exact workspace and matching new credentials", () =>
  Effect.gen(function*() {
    const snapshot = "e".repeat(64)
    const address = "example.org"
    const preview = {
      address,
      points: [{ id: snapshot, generation: crypto.randomUUID(), apps: [], at: 1, bytes: 0 }]
    }
    const password = crypto.randomUUID()
    const input = { address, snapshot, username: "owner", password, confirm: password, fenced: true, cutover: true }
    const decide = (edit: object) => authorizeRecovery(JSON.stringify({ ...input, ...edit }), preview)

    const offline = { _tag: "RecoveryRefused", reason: "Unfenced" } as const
    const point = { _tag: "HostUsage" } as const
    const credentials = { _tag: "HostUsage" } as const
    for (
      const [edit, message] of [
        [{ address: "elsewhere.org" }, point],
        [{ snapshot: "f".repeat(64) }, point],
        [{ fenced: false }, offline],
        [{ cutover: false }, offline],
        [{ confirm: "different" }, credentials],
        [{ password: "small", confirm: "small" }, credentials]
      ] as const
    ) yield* decide(edit).pipe(expectFailure(message))

    const approved = yield* decide({})
    assert.strictEqual(approved.snapshot, snapshot)
    assert.isFalse(JSON.stringify(approved).includes(password))
  }))
