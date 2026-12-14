import { assert, it } from "@effect/vitest"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { grantUntil } from "../../testing/src/Access.ts"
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

  yield* TestClock.adjust(1000)
  assert.isTrue(yield* Effect.isFailure(authorize(operation, [grant])))
}))
