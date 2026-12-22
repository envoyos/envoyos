/**
 * The generated `web/src/preview/handlers/notes.ts`: the `notes` group served from the preview's world.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/handlers/notes.ts`.
 * @internal
 */
export const notesHandlers = `import * as Store from "@envoyos/preview/Store"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { Api } from "../../../../shared/Api.ts"
import { createNote, removeNote, setCompact, updateNote } from "../actions/notes.ts"
import { recordId } from "../cast.ts"
import { notesIn, pageOf } from "../world/notes.ts"
import type { World } from "../world/world.ts"
import { type Access, access, ownerAccess } from "./access.ts"

const world = Store.read<World>()

const workspaceOf = (current: World, { name, owner, writable, expires, principal }: Access) => ({
  name,
  owner,
  writable,
  expires,
  compact: current.compact.includes(principal + ":" + name)
})

// What each read serves to \`access\`. The fixture test encodes the owner's view in every scenario.
export const notesFixtures = {
  workspace: (current: World) => workspaceOf(current, ownerAccess),
  list: (current: World) => pageOf(current, ownerAccess.name),
  archive: (current: World) => notesIn(current, ownerAccess.name).map(({ workspace: _, ...note }) => note),
  reminders: (current: World) => ({ _tag: current.reminders })
}

const writable = Effect.flatMap(
  access,
  (granted) => granted.writable ? Effect.succeed(granted) : Effect.fail(new Forbidden())
)

const findNote = Effect.fnUntraced(function*(id: string) {
  const { name } = yield* access
  const note = notesIn(yield* world, name).find((candidate) => candidate.id === id)
  if (!note) return yield* new Missing()

  const { workspace: _, ...found } = note
  return found
})

export const notesGroup = HttpApiBuilder.group(Api, "notes", (handlers) =>
  handlers.handleAll({
    workspace: Effect.fnUntraced(function*() {
      return workspaceOf(yield* world, yield* access)
    }),
    list: Effect.fnUntraced(function*({ query }) {
      const { name } = yield* access

      return pageOf(yield* world, name, query.before)
    }),
    read: ({ params }) => findNote(params.id),
    create: Effect.fnUntraced(function*({ payload }) {
      const { name } = yield* writable
      const next = yield* Store.act(createNote, name, payload.title, payload.content)

      return { id: recordId(next.serial), title: payload.title, content: payload.content }
    }),
    update: Effect.fnUntraced(function*({ params, payload }) {
      yield* writable
      yield* findNote(params.id)
      yield* Store.act(updateNote, params.id, payload.title, payload.content)

      return { id: params.id, title: payload.title, content: payload.content }
    }),
    remove: Effect.fnUntraced(function*({ params }) {
      yield* writable
      yield* findNote(params.id)
      yield* Store.act(removeNote, params.id)

      return params
    }),
    preferences: Effect.fnUntraced(function*({ payload }) {
      const { principal, name } = yield* access
      yield* Store.act(setCompact, principal, name, payload.compact)

      return payload
    }),
    archive: Effect.fnUntraced(function*() {
      const { name } = yield* access

      return notesIn(yield* world, name).map(({ workspace: _, ...note }) => note)
    }),
    reminders: Effect.fnUntraced(function*() {
      const { owner } = yield* access

      return owner ? { _tag: (yield* world).reminders } : { _tag: "Denied" as const }
    }),
    remind: Effect.fnUntraced(function*({ params, payload }) {
      const { owner } = yield* access
      const { now, reminders } = yield* world
      if (!owner) return { _tag: "Denied" as const }
      if (reminders !== "Available") return { _tag: reminders }

      yield* findNote(params.id)
      return { id: params.id, occurrence: payload.operation, recordedAt: now }
    })
  }))
`
