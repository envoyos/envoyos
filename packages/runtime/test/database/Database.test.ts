/**
 * Application migrations against PostgreSQL: each step applies once, and verification catches a changed history.
 */
import { assert, describe, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"

import { migrate, verify } from "../../src/Database.ts"
import { database } from "../fixtures/Database.ts"

const history = [
  { version: 1, sql: "CREATE TABLE notes (title text);\n--> statement-breakpoint\nCREATE INDEX ON notes (title)" },
  { version: 2, sql: "INSERT INTO notes VALUES ('welcome')" }
]

const titles = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* sql<{ title: string }>`SELECT title FROM notes ORDER BY title`

  return rows.map((row) => row.title)
})

describe("Database.migrate", () => {
  it.effect("applies each step once and only the new steps of a longer history", () =>
    Effect.gen(function*() {
      assert.strictEqual(yield* migrate("notes", history), 2)
      assert.strictEqual(yield* migrate("notes", history), 0)

      const longer = [...history, { version: 3, sql: "INSERT INTO notes VALUES ('second')" }]

      assert.strictEqual(yield* migrate("notes", longer), 1)
      assert.deepStrictEqual(yield* titles, ["second", "welcome"])
    }).pipe(Effect.provide(database)))

  it.effect("rolls back every step of a run when one step fails", () =>
    Effect.gen(function*() {
      const broken = [...history, { version: 3, sql: "INSERT INTO missing VALUES (1)" }]

      yield* migrate("notes", broken).pipe(expectFailure({ _tag: "MigrationError", reason: "Database" }))

      assert.strictEqual(yield* migrate("notes", history), 2)
    }).pipe(Effect.provide(database)))

  it.effect("refuses to continue a history whose applied steps changed", () =>
    Effect.gen(function*() {
      yield* migrate("notes", history)
      const edited = [
        history[0],
        { version: 2, sql: "INSERT INTO notes VALUES ('edited')" },
        { version: 3, sql: "INSERT INTO notes VALUES ('third')" }
      ]

      yield* migrate("notes", edited).pipe(expectFailure({ _tag: "MigrationError", reason: "Divergent" }))

      assert.deepStrictEqual(yield* titles, ["welcome"])
    }).pipe(Effect.provide(database)))

  it.effect("refuses a history that does not count up from version 1", () =>
    Effect.gen(function*() {
      yield* migrate("notes", [{ version: 2, sql: "SELECT 1" }]).pipe(
        expectFailure({ _tag: "MigrationError", reason: "Invalid" })
      )
      yield* migrate("notes", [history[0], { version: 3, sql: "SELECT 1" }]).pipe(
        expectFailure({ _tag: "MigrationError", reason: "Invalid" })
      )
    }).pipe(Effect.provide(database)))
})

describe("Database.verify", () => {
  it.effect("accepts the exact history that was applied", () =>
    Effect.gen(function*() {
      yield* migrate("notes", history)

      yield* verify("notes", history)
    }).pipe(Effect.provide(database)))

  it.effect("reports a changed, missing or foreign history as divergent", () =>
    Effect.gen(function*() {
      yield* migrate("notes", history)
      const cases = [
        ["a changed step", [history[0], { version: 2, sql: "INSERT INTO notes VALUES ('edited')" }]],
        ["a step not yet applied", [...history, { version: 3, sql: "SELECT 1" }]],
        ["an applied step the release no longer has", [history[0]]]
      ] as const

      for (const [name, steps] of cases) {
        const error = yield* Effect.flip(verify("notes", steps))

        assert.strictEqual(error.reason, "Divergent", name)
      }
      yield* verify("journal", history).pipe(expectFailure({ _tag: "MigrationError", reason: "Divergent" }))
    }).pipe(Effect.provide(database)))
})
