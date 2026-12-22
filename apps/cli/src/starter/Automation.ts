/**
 * Notes cleanup runs only after a soft delete commits.
 * @stability unstable
 * @since 0.0.1
 */
import { make } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

/**
 * The manifest fields a background app adds: the `note.cleanup` job and the capability it needs.
 * @internal
 */
export const automationManifest = {
  jobs: [make({
    name: "note.cleanup",
    version: 1,
    timeout: 60000,
    attempts: 3,
    concurrency: 1,
    input: Schema.Struct({ id: Schema.String, workspace: Schema.String }),
    output: Schema.Struct({ id: Schema.String }),
    capabilities: ["notes.write"]
  })]
}

/**
 * The generated `server/Automation.ts`, which enqueues and runs the Notes cleanup job.
 * @internal
 */
export const automationFiles = {
  "server/Automation.ts": `import { OutboxError } from "@envoyos/runtime/Outbox"
import { dispatchOutbox, run, WorkerError } from "@envoyos/runtime/Worker"
import { Effect, Schedule, Schema } from "effect"
import { SqlClient } from "effect/sql"

import { application } from "../app.ts"

export const intent = (installation: string, owner: string, revision: number, id: string, workspace: string) => ({
  installation,
  owner,
  revision,
  request: { job: "note.cleanup", version: 1, key: id, input: { id, workspace } }
})

export const cleanup = Effect.fn("Notes.cleanup")(function*(id: string, workspace: string) {
  const sql = yield* SqlClient.SqlClient

  yield* sql\`DELETE FROM notes WHERE workspace = \${workspace} AND id = \${id} AND trashed\`
})

const Input = Schema.Struct({ id: Schema.String.check(Schema.isUUID()), workspace: Schema.String })

const work = run(application, {
  "note.cleanup": (assignment) =>
    Effect.gen(function*() {
      const { id, workspace } = yield* Schema.decodeUnknownEffect(Input)(assignment.input)

      yield* cleanup(id, workspace)

      return { id }
    })
})

// A configuration mismatch, a rejected claim or a missing setting fails the same way on every attempt.
// It ends the process so the container restarts and Console shows the failure.
const transient = (error: unknown) =>
  error instanceof WorkerError
    ? error.reason !== "Configuration" && error.reason !== "Rejected"
    : error instanceof OutboxError && error.reason !== "Invalid"

const supervise = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.tapCause(Effect.logError),
    Effect.retry({
      while: transient,
      schedule: Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("1 minute")])
    })
  )

// Each loop restarts on its own, so a failed claim never stops outbox delivery.
export const worker = Effect.all([supervise(work), supervise(dispatchOutbox(application))], {
  concurrency: "unbounded",
  discard: true
})
`
}
