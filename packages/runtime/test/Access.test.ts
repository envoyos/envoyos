import { assert, it } from "@effect/vitest"
import { grantUntil } from "@envoyos/testing/Access"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"

import { authorize } from "../src/Access.ts"

it.effect("requires an unexpired grant for the exact authenticated operation", () => Effect.gen(function*() {
  const operation = {
    installation: "demo",
    app: "journal",
    actor: "guest",
    capability: "files.read",
    resource: "folder/1"
  }
  const grant = grantUntil(operation, (yield* Clock.currentTimeMillis) + 1000)

  yield* authorize(operation, [grant])
  for (const key of Object.keys(operation)) {
    assert.strictEqual((yield* Effect.flip(authorize({ ...operation, [key]: "other" }, [grant])))._tag, "AccessDenied")
  }
  assert.isTrue(yield* Effect.isFailure(authorize(operation, [])))

  const unbounded = { ...grant, expiresAt: Infinity }
  const anonymous = { ...operation, actor: "" }

  assert.strictEqual((yield* Effect.flip(authorize(operation, [unbounded])))._tag, "AccessDenied")
  assert.strictEqual(
    (yield* Effect.flip(authorize(anonymous, [{ ...grant, actor: "" }])))._tag,
    "AccessDenied"
  )
  yield* authorize(operation, [unbounded, grant])

  yield* TestClock.adjust(1000)
  assert.isTrue(yield* Effect.isFailure(authorize(operation, [grant])))
}))
