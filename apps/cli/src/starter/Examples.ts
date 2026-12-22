/**
 * The cross-app examples a background starter can add: `provides` offers an operation to other apps, `uses` calls one
 * through a generated contract, and `subscribes` runs a job for each event another app publishes. Each one is live
 * code the generated app compiles and tests.
 * @stability unstable
 * @since 0.0.1
 */
import { make as job } from "@envoyos/sdk/Jobs"
import { EventDelivery, make as operation } from "@envoyos/sdk/Operations"
import { Schema } from "effect"

/**
 * A cross-app example.
 * @internal
 */
export type Example = "provides" | "uses" | "subscribes"

/**
 * Every example, in the order the CLI lists them.
 * @internal
 */
export const examples = ["provides", "uses", "subscribes"] as const

/**
 * The manifest id the `uses` and `subscribes` examples call. A starter created as `notes` with `--example provides`
 * answers them.
 * @internal
 */
export const provider = "notes"

const created = operation({
  name: "create_note",
  version: 1,
  title: "Create a note",
  description: "Save a private note for the owner.",
  risk: "write",
  audiences: ["apps"],
  resource: "note",
  input: Schema.Struct({
    title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
    content: Schema.String.check(Schema.isMaxLength(10000))
  }),
  output: Schema.Struct({ id: Schema.String, title: Schema.String }),
  job: { name: "note.create", version: 1, timeout: 30000, attempts: 3, concurrency: 4, capabilities: ["notes.write"] }
})

const seen = job({
  name: "note.seen",
  version: 1,
  timeout: 30000,
  attempts: 5,
  concurrency: 2,
  input: EventDelivery,
  output: Schema.Struct({ event: Schema.String })
})

/**
 * The manifest fields an example adds to the background starter's.
 * @internal
 */
export const exampleManifest = (example: Example) => {
  switch (example) {
    case "provides":
      return { jobs: [created.job], provides: [created.provided], optional: [] }
    case "uses":
      return {
        jobs: [],
        provides: [],
        optional: ["apps.call"],
        uses: [{
          app: provider,
          purpose: "Copy notes into Notes.",
          required: false,
          operations: [{ name: "create_note", version: 1 }]
        }]
      }
    case "subscribes":
      return {
        jobs: [seen],
        provides: [],
        optional: ["events.subscribe"],
        uses: [{
          app: provider,
          purpose: "Follow changes to notes in Notes.",
          required: false,
          events: [{ topic: "note.updated", version: 1, job: "note.seen" }]
        }]
      }
  }
}

/**
 * The worker handlers an example adds to `server/Automation.ts`: its package and local imports and its entries in
 * `run`.
 * @internal
 */
export const exampleWorker = (example: Example | undefined) => {
  switch (example) {
    case "provides":
      return {
        external: "",
        local: "import { CreateNote, createNote } from \"./Provided.ts\"\n",
        handlers: `,
  "note.create": (assignment) =>
    Effect.gen(function*() {
      const input = yield* Schema.decodeUnknownEffect(CreateNote)(assignment.input)

      return yield* createNote(input)
    })`
      }
    case "subscribes":
      return {
        external: "import { EventDelivery } from \"@envoyos/sdk/Operations\"\n",
        local: "import { noteSeen } from \"./Subscribed.ts\"\n",
        handlers: `,
  "note.seen": (assignment) =>
    Effect.gen(function*() {
      const delivery = yield* Schema.decodeUnknownEffect(EventDelivery)(assignment.input)

      return yield* noteSeen(delivery)
    })`
      }
    default:
      return { external: "", local: "", handlers: "" }
  }
}

const provided = `import { Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"

// The same input the manifest's create_note operation declares. Core checks it before the job runs.
export const CreateNote = Schema.Struct({
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  content: Schema.String.check(Schema.isMaxLength(10000))
})

// Another app called create_note. Core already checked that the owner granted that app's use, and the run carries
// the owner, so the note goes to the owner's private notes. assignment.caller names the calling app.
export const createNote = Effect.fn("Notes.createNote")(function*(input: typeof CreateNote.Type) {
  const sql = yield* SqlClient.SqlClient
  const [row] = yield* sql<{ id: string }>\`
    INSERT INTO notes (workspace, title, content) VALUES ('_private', \${input.title}, \${input.content}) RETURNING id
  \`

  return { id: row!.id, title: input.title }
})
`

const linked = `import { Apps } from "@envoyos/runtime/Apps"
import { client } from "@envoyos/sdk/Contracts"
import { Effect } from "effect"

import { contract } from "../shared/contracts/notes.gen.ts"

// Copies a note into the Notes app as the signed-in owner. Provide Apps with Apps.layer on an installed request, or
// call Worker.call inside a job that declares apps.call. Core checks the owner's grant on every call, so this fails
// with ServiceError Denied until the owner approves the use in Console. The note's id keeps retries to one copy.
export const copyToNotes = Effect.fn("Linked.copyToNotes")(function*(note: {
  readonly id: string
  readonly title: string
  readonly content: string
}) {
  const notes = client(contract, yield* Apps)
  const { status, output } = yield* notes.create_note.v1.call(
    { title: note.title, content: note.content },
    { key: "copy:" + note.id }
  )

  return { status, copy: output?.id }
})
`

const linkedTest = `import { Apps } from "@envoyos/runtime/Apps"
import { provider } from "@envoyos/testing/Fixtures"
import { Effect, Layer } from "effect"
import { expect, it } from "vitest"

import { copyToNotes } from "../server/Linked.ts"
import { contract } from "../shared/contracts/notes.gen.ts"

// A fake Notes app stands in for the real one, so the test needs neither Core nor the network.
const notes = Layer.effect(
  Apps,
  provider(contract, { create_note: { v1: ({ title }) => Effect.succeed({ id: "copy-1", title }) } })
)

it("copies a note into Notes once per note", async () => {
  const note = { id: "note-1", title: "Plan", content: "Ship it" }

  const [first, retried] = await Effect.runPromise(
    Effect.all([copyToNotes(note), copyToNotes(note)]).pipe(Effect.provide(notes))
  )

  expect(first).toEqual({ status: "succeeded", copy: "copy-1" })
  expect(retried).toEqual(first)
})
`

const subscribed = `import * as Events from "@envoyos/runtime/Events"
import type { EventDelivery } from "@envoyos/sdk/Operations"
import { Effect } from "effect"

// Core runs note.seen once per note.updated event Notes publishes, after the owner grants the subscription. A
// redelivered event has the same event id, so record it idempotently when you store it.
export const noteSeen = Effect.fn("Subscribed.noteSeen")(function*(delivery: EventDelivery) {
  yield* Effect.logInfo("Note changed in Notes").pipe(
    Effect.annotateLogs({ event: delivery.event, note: delivery.resource.id, revision: delivery.resource.revision })
  )

  return { event: delivery.event }
})

// Reads the events missed while the app was away, oldest first. Keep the page's next cursor for the next read.
export const catchUp = (after?: string) =>
  Events.read({
    topics: [{ app: "notes", topic: "note.updated", version: 1 }],
    ...(after === undefined ? {} : { after })
  })
`

/**
 * The files an example adds. `contract` is the generated contract of the `uses` example's provider.
 * @internal
 */
export const exampleFiles = (example: Example | undefined, contract: string | undefined): Record<string, string> => {
  switch (example) {
    case "provides":
      return { "server/Provided.ts": provided }
    case "uses":
      return {
        "server/Linked.ts": linked,
        "test/Linked.test.ts": linkedTest,
        ...contract === undefined ? {} : { "shared/contracts/notes.gen.ts": contract }
      }
    case "subscribes":
      return { "server/Subscribed.ts": subscribed }
    default:
      return {}
  }
}

/**
 * The README paragraph an example adds.
 * @internal
 */
export const exampleReadme = (example: Example | undefined) => {
  switch (example) {
    case "provides":
      return "Other apps can call create_note once the owner approves their use in Console. server/Provided.ts runs it on the worker as the owner.\n"
    case "uses":
      return "server/Linked.ts calls create_note in the notes app through shared/contracts/notes.gen.ts. Regenerate that file with envoyos app contract notes --from <release.json> --out shared/contracts/notes.gen.ts when Notes publishes a new version. The owner approves the use in Console before the first call.\n"
    case "subscribes":
      return "Core runs the note.seen job for each note.updated event the notes app publishes, once the owner approves the subscription in Console. server/Subscribed.ts handles it and reads missed events with Events.read.\n"
    default:
      return ""
  }
}
