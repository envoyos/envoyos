/**
 * Notes cleanup runs only after a soft delete commits, and an MCP tool searches note titles on the worker.
 * @stability unstable
 * @since 0.0.1
 */
import { make } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

import { type Example, exampleWorker } from "./Examples.ts"

/**
 * The manifest fields a background app adds: the `note.cleanup` job, and the `note.search` job behind the
 * `search_notes` operation it provides to MCP. The tool appears to the owner's MCP clients once the owner grants
 * `mcp.tools`.
 * @internal
 */
export const automationManifest = {
  jobs: [
    make({
      name: "note.cleanup",
      version: 1,
      timeout: 60000,
      attempts: 3,
      concurrency: 1,
      input: Schema.Struct({ id: Schema.String, workspace: Schema.String }),
      output: Schema.Struct({ id: Schema.String }),
      capabilities: ["notes.write"]
    }),
    make({
      name: "note.search",
      version: 1,
      timeout: 30000,
      attempts: 1,
      concurrency: 4,
      input: Schema.Struct({ query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)) }),
      output: Schema.Struct({ notes: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })) }),
      capabilities: ["notes.read"]
    })
  ],
  provides: [{
    name: "search_notes",
    version: 1,
    job: "note.search",
    title: "Search notes",
    description: "Find the owner's private notes whose title contains the query.",
    risk: "read" as const,
    audiences: ["mcp" as const]
  }]
}

/**
 * The generated `server/Automation.ts`, which enqueues and runs the Notes cleanup job, runs the search tool's job and
 * runs the jobs of a cross-app `example`.
 * @internal
 */
export const automationFiles = (example?: Example) => {
  const { external, local, handlers } = exampleWorker(example)

  return {
    "server/Automation.ts": `import { OutboxError } from "@envoyos/runtime/Outbox"
import { dispatchOutbox, run, WorkerError } from "@envoyos/runtime/Worker"
${external}import { Effect, Schedule, Schema } from "effect"
import { SqlClient } from "effect/sql"

import { application } from "../app.ts"
${local}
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

// Only the owner's MCP clients call tools, so the search reads the owner's private notes.
export const search = Effect.fn("Notes.search")(function*(query: string) {
  const sql = yield* SqlClient.SqlClient

  return yield* sql<{ id: string; title: string }>\`
    SELECT id, title FROM notes
    WHERE workspace = '_private' AND NOT trashed AND strpos(lower(title), lower(\${query})) > 0
    ORDER BY id DESC LIMIT 20
  \`
})

const Input = Schema.Struct({ id: Schema.String.check(Schema.isUUID()), workspace: Schema.String })

const Query = Schema.Struct({ query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)) })

const work = run(application, {
  "note.cleanup": (assignment) =>
    Effect.gen(function*() {
      const { id, workspace } = yield* Schema.decodeUnknownEffect(Input)(assignment.input)

      yield* cleanup(id, workspace)

      return { id }
    }),
  "note.search": (assignment) =>
    Effect.gen(function*() {
      const { query } = yield* Schema.decodeUnknownEffect(Query)(assignment.input)
      const notes = yield* search(query)

      return { notes: notes.map(({ id, title }) => ({ id, title })) }
    })${handlers}
})

// A configuration mismatch, a refused or rejected claim or a missing setting fails the same way on every attempt.
// It ends the process so the container restarts and Console shows the failure.
const transient = (error: unknown) =>
  error instanceof WorkerError
    ? error.reason !== "Configuration" && error.reason !== "Denied" && error.reason !== "Rejected"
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
}
