/**
 * Linked Alpha's worker: the jobs behind the operations it provides. A note a job creates takes the run's id, so a
 * retried run returns the same note and sends the same event.
 * @stability unstable
 * @since 0.0.1
 */
import { run, service, type Work } from "@envoyos/runtime/Worker"
import type { Assignment } from "@envoyos/sdk/Jobs"
import { Effect, Schema } from "effect"
import type { SqlClient } from "effect/sql"

import { application } from "../app.ts"
import { CaptureInput, captureNote, CreateInput, createNote, GetInput, getNote } from "../shared/Notes.ts"
import { create, find, publication } from "./Notes.ts"

// `get_note` for an id Linked Alpha does not hold. The run ends failed, as Core reports it to the caller.
class NoteMissing extends Schema.TaggedError<NoteMissing>()("NoteMissing", { id: Schema.String }) {}

const created = Effect.fnUntraced(function*(assignment: typeof Assignment.Type, title: string) {
  const note = yield* create(assignment.id, title)

  yield* service(assignment, "events.publish", "note.updated", publication(note, assignment.id))

  return note
})

// A failing handler ends its run failed, which Core reports to the caller.
const handlers: Readonly<Record<string, Work<unknown, SqlClient.SqlClient>>> = {
  [createNote.job.name]: (assignment) =>
    Effect.gen(function*() {
      const { title, hold } = yield* Schema.decodeUnknownEffect(CreateInput)(assignment.input)
      if (hold) yield* Effect.sleep(hold)

      return yield* created(assignment, title)
    }),
  [getNote.job.name]: (assignment) =>
    Effect.gen(function*() {
      const { id } = yield* Schema.decodeUnknownEffect(GetInput)(assignment.input)
      const note = yield* find(id)
      if (!note) return yield* new NoteMissing({ id })

      return note
    }),
  [captureNote.job.name]: (assignment) =>
    Effect.gen(function*() {
      const { text, reference } = yield* Schema.decodeUnknownEffect(CaptureInput)(assignment.input)
      const title = (text ?? reference ?? "Shared item").split("\n")[0]!.slice(0, 200)

      return yield* created(assignment, title)
    })
}

/**
 * Claims and runs the jobs until interrupted.
 * @stability unstable
 * @category workers
 * @since 0.0.1
 */
export const worker = run(application, handlers)
