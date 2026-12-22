/**
 * Linked Alpha's notes: storage, the owner's routes, the event and search record each change sends, the records
 * that link to a note, and the answers Core's reference resolution gets.
 * @stability unstable
 * @since 0.0.1
 */
import * as Events from "@envoyos/runtime/Events"
import * as Search from "@envoyos/runtime/Search"
import type { Answer, LocalReference, Viewer } from "@envoyos/sdk/References"
import { Clock, Effect, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"

import { type Note, Title } from "../shared/Notes.ts"

const columns = "id::text AS id, title, revision"

/**
 * Creates a note once per `id`, so a retried job or request returns the note it created before.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const create = Effect.fn("Notes.create")(function*(id: string, title: string) {
  const sql = yield* SqlClient.SqlClient
  const now = yield* Clock.currentTimeMillis

  yield* sql`INSERT INTO notes (id, title, updated) VALUES (${id}, ${title}, ${now}) ON CONFLICT (id) DO NOTHING`
  const [note] = yield* sql<Note>`SELECT ${sql.literal(columns)} FROM notes WHERE id = ${id}`

  return note!
})

/**
 * Reads one note, or `undefined` when there is none.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const find = Effect.fn("Notes.find")(function*(id: string) {
  const sql = yield* SqlClient.SqlClient
  if (!Schema.is(Schema.String.check(Schema.isUUID()))(id)) return undefined

  const [note] = yield* sql<Note>`SELECT ${sql.literal(columns)} FROM notes WHERE id = ${id}`

  return note
})

/**
 * The `note.updated` publication for a note's current revision. The key is stable per revision, so a retry sends the
 * same event.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const publication = (note: Note, key: string) => ({
  key,
  name: "note.updated",
  version: 1,
  id: note.id,
  revision: note.revision,
  fields: { title: note.title }
})

const projection = (note: Note) => ({
  kind: "note",
  id: note.id,
  revision: note.revision,
  title: note.title,
  text: "",
  path: "/?note=" + note.id,
  deleted: false
})

// The owner's change is stored first. Its event and search record follow, and a failure there is logged, not undone.
const announce = (note: Note, key: string) =>
  Effect.all([Events.publish(publication(note, key)), Search.project(projection(note))], { discard: true }).pipe(
    Effect.catchCause((cause) => Effect.logWarning("Could not announce the note", cause))
  )

const Body = Schema.Struct({ title: Title })

const body = HttpServerRequest.schemaBodyJson(Body)

const NoteId = HttpRouter.schemaPathParams(Schema.Struct({ id: Schema.String.check(Schema.isUUID()) }))

/**
 * The owner's routes: list, create and rename notes, and list the records in other apps that link to a note.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const routes = HttpRouter.addAll([
  HttpRouter.route(
    "GET",
    "/api/notes",
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const notes = yield* sql<Note>`SELECT ${sql.literal(columns)} FROM notes ORDER BY updated DESC LIMIT 100`

      return HttpServerResponse.jsonUnsafe({ notes })
    })
  ),
  HttpRouter.route(
    "POST",
    "/api/notes",
    Effect.gen(function*() {
      const { title } = yield* body
      const id = randomUUID()
      const note = yield* create(id, title)

      yield* announce(note, id)

      return HttpServerResponse.jsonUnsafe(note)
    }).pipe(Effect.catchTag("SchemaError", () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))))
  ),
  HttpRouter.route(
    "POST",
    "/api/notes/:id",
    Effect.gen(function*() {
      const { id } = yield* NoteId
      const { title } = yield* body
      const sql = yield* SqlClient.SqlClient
      const now = yield* Clock.currentTimeMillis

      const [note] = yield* sql<Note>`
        UPDATE notes SET title = ${title}, revision = revision + 1, updated = ${now}
        WHERE id = ${id} RETURNING ${sql.literal(columns)}
      `
      if (!note) return HttpServerResponse.empty({ status: 404 })

      yield* announce(note, randomUUID())

      return HttpServerResponse.jsonUnsafe(note)
    }).pipe(Effect.catchTag("SchemaError", () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))))
  ),
  HttpRouter.route(
    "GET",
    "/api/notes/:id/links",
    Effect.gen(function*() {
      const { id } = yield* NoteId
      const { items } = yield* Search.backlinks("note", { id })

      return HttpServerResponse.jsonUnsafe({ links: items })
    }).pipe(Effect.catchTag("SchemaError", () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))))
  )
])

/**
 * Core's reference resolution: the owner may change every note, and a guest sees none.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const resolveNotes = Effect.fn("Notes.resolve")(function*(
  viewer: Viewer,
  references: ReadonlyArray<typeof LocalReference.Type>
) {
  return yield* Effect.forEach(references, (reference) =>
    reference.kind !== "note"
      ? Effect.succeed(undefined)
      : Effect.map(find(reference.id), (note): Answer | undefined =>
        note && {
          access: viewer.kind === "owner" ? "write" : "none",
          title: note.title,
          path: "/?note=" + note.id,
          revision: note.revision
        }))
})
