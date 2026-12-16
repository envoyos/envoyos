/**
 * Journal job contracts and installed worker.
 * @stability unstable
 * @since 0.0.1
 */
import { make } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

const entry = {
  version: 1,
  timeout: 300_000,
  concurrency: 2,
  attempts: 3,
  input: Schema.Struct({
    title: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
    content: Schema.String.check(Schema.isMaxLength(100_000))
  }),
  output: Schema.Struct({ id: Schema.String })
}

/** @internal */
export const automationManifest = {
  jobs: [
    make({ ...entry, name: "entry.create", capabilities: ["entries.write", "events.receive"] }),
    make({ ...entry, name: "entry.append", capabilities: ["entries.write", "mcp.tools"] }),
    make({
      ...entry,
      name: "entry.capture",
      input: Schema.Struct({
        command: Schema.Literal("capture"),
        text: Schema.String.check(Schema.isMaxLength(4096)),
        interaction: Schema.optionalKey(Schema.String)
      }),
      capabilities: ["entries.write", "telegram.commands"]
    }),
    make({
      name: "digest.weekly",
      version: 1,
      timeout: 120000,
      attempts: 3,
      concurrency: 1,
      input: Schema.Record(Schema.String, Schema.String),
      output: Schema.Struct({ count: Schema.Int }),
      capabilities: ["entries.read", "notifications.send"]
    })
  ],
  tools: [{
    name: "append",
    job: "entry.append",
    risk: "write",
    description: "Save a journal entry with a title and content."
  }],
  events: [{ name: "entry.created", version: 1, resource: "entry", fields: [] }],
  telegram: [{ command: "capture", job: "entry.capture" }],
  notifications: ["summary.ready"]
} as const

/** @internal */
export const automationFiles = {
  "server/Automation.ts": `import { once } from "@envoyos/runtime/Outbox"
import * as Workflow from "@envoyos/runtime/Workflow"
import { run, service } from "@envoyos/runtime/Worker"
import type { Assignment } from "@envoyos/sdk/Jobs"
import { TelegramInput } from "@envoyos/sdk/Telegram"
import { Clock, Effect, Schedule, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"

import { application } from "../app.ts"
import { Draft } from "../shared/Api.ts"
import { write } from "./Journal.ts"

export const capture = Effect.fn("Journal.capture")(function*(input: Schema.Json) {
  const { text } = yield* Schema.decodeUnknownEffect(TelegramInput)(input)
  return yield* Schema.decodeUnknownEffect(Draft)({
    title: Array.from(text.trim().split("\\n")[0]).slice(0,100).join(""),
    content: text
  })
})

const create = Effect.fn("Journal.create")(function*(assignment: typeof Assignment.Type) {
  return yield* once({
    run: assignment.id, step: "create", digest: assignment.inputDigest, deadline: assignment.deadline
  }, Schema.Struct({ id: Schema.String }), Effect.gen(function*() {
    const draft = yield* (assignment.job === "entry.capture"
      ? capture(assignment.input)
      : Schema.decodeUnknownEffect(Draft)(assignment.input))
    const id = randomUUID()
    yield* write(id, 0, { ...draft, updatedAt: yield* Clock.currentTimeMillis, attachment:null })
    return { id }
  }))
})

const digest = Effect.fn("Journal.digest")(function*(assignment: typeof Assignment.Type) {
  const result = yield* Workflow.step("count", assignment.input, Schema.Struct({ count: Schema.Int }), Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    const start = (yield* Clock.currentTimeMillis) - 7 * 86400000
    const [row] = yield* sql<{count:number}>\`SELECT count(*)::int AS count FROM entries WHERE "updatedAt">=\${start}\`
    return { count: row.count }
  }))
  yield* Workflow.deduplicated("notify", result, Schema.String, (key) =>
    service(assignment, "notifications.send", "summary.ready", {
    category: "summary.ready",
    urgency: "normal",
    title: "Weekly journal summary",
    summary: result.count + (result.count === 1 ? " entry" : " entries") + " updated in the last seven days.",
    dedupe: "digest:" + key
  }))
  return result
})

// Optional grants can change without restarting the API.
export const worker = run(application, {
  "entry.create": create,
  "entry.append": create,
  "entry.capture": create,
  "digest.weekly": digest
}).pipe(
  Effect.retry({ while: error => error._tag === "WorkerError" && error.reason === "Denied", schedule: Schedule.spaced("1 minute") }),
  Effect.catch(() => Effect.logError("Journal worker stopped. Verify the installed release and credentials."))
)
`,
  "test/Automation.test.ts": `import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { capture } from "../server/Automation.ts"

it.effect("captures a multiline message and rejects blank entries", () => Effect.gen(function*() {
  const text = "One day\\nA second line"
  assert.deepStrictEqual(yield* capture({ command:"capture", text }), { title:"One day", content:text })
  yield* Effect.flip(capture({ command:"capture", text:"    " }))
}))
`
}
