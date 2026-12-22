/**
 * The metered provider enforces its call cap through a simulated outage, and a fake provider app answers calls the way
 * Core does.
 */
import { assert, it } from "@effect/vitest"
import { client, type Contract } from "@envoyos/sdk/Contracts"
import { Effect, Schema } from "effect"

import { limited, provider } from "../src/Fixtures.ts"

it.effect("concurrent provider attempts respect the cap through an outage", () => Effect.gen(function*() {
  const model = yield* limited(2)
  yield* model.outage(true)
  assert.strictEqual((yield* Effect.flip(model.call(Effect.void)))._tag, "Unavailable")
  yield* model.outage(false)
  let calls = 0
  const attempt = model.call(Effect.sync(() => ++calls)).pipe(
    Effect.match({ onSuccess: () => "ok", onFailure: (error) => error._tag })
  )
  const outcomes = yield* Effect.all([attempt, attempt], { concurrency: "unbounded" })
  assert.deepStrictEqual(outcomes.sort(), ["QuotaExceeded", "ok"])
  assert.strictEqual(calls, 1)
  assert.strictEqual(yield* model.remaining, 0)
}))

const Notes = {
  app: "notes",
  operations: {
    create_note: {
      v1: {
        name: "create_note",
        version: 1,
        risk: "write",
        digest: "a".repeat(64),
        input: Schema.Struct({ title: Schema.NonEmptyString }),
        output: Schema.Struct({ id: Schema.String, title: Schema.String })
      }
    },
    archive_note: {
      v1: {
        name: "archive_note",
        version: 1,
        risk: "write",
        digest: "b".repeat(64),
        input: Schema.Struct({ id: Schema.String }),
        output: Schema.Struct({ id: Schema.String })
      }
    }
  }
} as const satisfies Contract

it.effect("a fake provider answers typed calls like Core, without a handler or provider it was not given", () =>
  Effect.gen(function*() {
    let created = 0
    const apps = yield* provider(Notes, {
      create_note: {
        v1: ({ title }) => title === "Fail" ? Effect.fail("full") : Effect.sync(() => ({ id: "n" + ++created, title }))
      }
    })
    const notes = client(Notes, apps)

    const first = yield* notes.create_note.v1.call({ title: "Plan" }, { key: "plan" })
    const again = yield* notes.create_note.v1.call({ title: "Plan" }, { key: "plan" })
    assert.deepStrictEqual(
      [first.status, first.output, again.run],
      ["succeeded", { id: "n1", title: "Plan" }, first.run]
    )
    assert.deepStrictEqual(yield* notes.create_note.v1.inspect(first), first)

    const reused = yield* Effect.flip(notes.create_note.v1.call({ title: "Other" }, { key: "plan" }))
    const failed = yield* notes.create_note.v1.call({ title: "Fail" }, { key: "fail" })
    const invalid = yield* Effect.flip(notes.create_note.v1.call({ title: "" }, { key: "empty" }))
    const unanswered = yield* Effect.flip(notes.archive_note.v1.call({ id: "n1" }, { key: "archive" }))
    const elsewhere = yield* Effect.flip(apps.call("tasks", "create_note", 1, {}, { key: "task" }))
    const changed = yield* Effect.flip(
      apps.call("notes", "create_note", 1, { title: "X" }, { key: "changed", contract: "c".repeat(64) })
    )

    assert.strictEqual(failed.status, "failed")
    assert.isUndefined(failed.output)
    assert.deepStrictEqual(
      [reused, invalid, unanswered, elsewhere, changed].map((error) => error.reason),
      ["Conflict", "Invalid", "Missing", "Missing", "Conflict"]
    )
    assert.strictEqual(created, 1)
  }))
