/**
 * Disposable app and observed provider writes for the workflow restart drill.
 * @stability unstable
 * @since 0.0.1
 */
import { database, migrate } from "@envoyos/runtime/Database"
import * as Outbox from "@envoyos/runtime/Outbox"
import { dispatchOutbox, run, sender } from "@envoyos/runtime/Worker"
import * as Workflow from "@envoyos/runtime/Workflow"
import { Config, Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { SqlClient } from "effect/sql"

const manifest = { id: "receipts", version: "1.0.0", jobs: [{ name: "sample.rebuild", version: 1 }] }
const stop = Effect.sync(() => process.kill(process.pid, "SIGKILL"))

const worker = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const mode = yield* Config.NonEmptyString("DRILL")
  if (mode === "migrate") {
    return yield* migrate(manifest.id, [
      { version: 1, sql: Outbox.migration },
      {
        version: 2,
        sql:
          "CREATE TABLE documents (id integer primary key); --> statement-breakpoint\n CREATE TABLE observations (activity text not null)"
      }
    ])
  }

  const { installation, deliver } = yield* sender(manifest)
  if (mode === "commit") {
    const owner = yield* Config.NonEmptyString("DRILL_OWNER")
    yield* sql.withTransaction(Effect.gen(function*() {
      yield* sql`INSERT INTO documents VALUES (1)`
      yield* Outbox.enqueue({
        installation,
        owner,
        revision: 1,
        request: {
          job: "sample.rebuild",
          version: 1,
          key: "document:1",
          input: { trigger: "manual" }
        }
      })
    }))
    return yield* stop
  }
  if (mode === "unacknowledged") {
    return yield* Outbox.dispatch(installation, (intent) => deliver(intent).pipe(Effect.tap(() => stop)))
  }

  yield* Effect.forkChild(dispatchOutbox(manifest))
  return yield* run(manifest, {
    "sample.rebuild": Effect.fnUntraced(function*(assignment) {
      for (const name of ["first", "second"]) {
        yield* Workflow.step(
          name,
          assignment.input,
          Schema.String,
          sql`INSERT INTO observations VALUES (${name})`.pipe(Effect.as(name))
        )
      }

      if (assignment.generation === 1) return yield* stop
      yield* Workflow.external(
        "notify",
        assignment.input,
        Effect.gen(function*() {
          yield* sql`INSERT INTO observations VALUES ('send')`
          // Simulate the receiver accepting the message and the response disappearing.
          return yield* Effect.fail("lost reply")
        })
      )
      return { text: "recovered", failed: false }
    })
  }, 1)
})

await Effect.runPromise(worker.pipe(Effect.provide(database), Effect.provide(FetchHttpClient.layer)))
