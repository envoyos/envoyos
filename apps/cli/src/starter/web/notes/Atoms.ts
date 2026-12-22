/**
 * The generated `web/src/features/notes/atoms/notes.ts`: Notes queries and per-record writes with their keys.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `atoms/notes.ts` of the notes feature.
 * @internal
 */
export const notesAtoms = `import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import type { Preferences, Save } from "../../../../../shared/Api.ts"
import { NotesApiClient } from "../../../lib/api.ts"
import { endpointWrite } from "../../../lib/endpointWrite.ts"

// A write refreshes every query under the keys it names.
export const noteKeys = {
  workspace: ["workspace"],
  list: ["notes"],
  detail: (id: string) => ["note:" + id],
  reminders: ["reminders"]
}

export const workspaceAtom = NotesApiClient.query("notes", "workspace", {
  reactivityKeys: noteKeys.workspace,
  timeToLive: "5 minutes"
})

// One atom per page. The empty cursor reads the newest notes.
export const notesPageAtom = Atom.family((before: string) =>
  NotesApiClient.query("notes", "list", {
    query: before === "" ? {} : { before },
    reactivityKeys: noteKeys.list,
    timeToLive: "1 minute"
  })
)

export const noteAtom = Atom.family((id: string) =>
  NotesApiClient.query("notes", "read", {
    params: { id },
    reactivityKeys: noteKeys.detail(id),
    timeToLive: "1 minute"
  })
)

export const remindersAtom = NotesApiClient.query("notes", "reminders", {
  reactivityKeys: noteKeys.reminders,
  timeToLive: "5 minutes"
})

export const createNote = NotesApiClient.runtime.fn<typeof Save.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* NotesApiClient

    return yield* client.notes.create({ payload }).pipe(endpointWrite(noteKeys.list))
  })
)

export const updateNote = Atom.family((id: string) =>
  NotesApiClient.runtime.fn<typeof Save.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* NotesApiClient

      return yield* client.notes.update({ params: { id }, payload }).pipe(
        endpointWrite([...noteKeys.list, ...noteKeys.detail(id)])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

export const deleteNote = Atom.family((id: string) =>
  NotesApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* NotesApiClient

      return yield* client.notes.remove({ params: { id } }).pipe(endpointWrite(noteKeys.list))
    })
  ).pipe(Atom.setIdleTTL(0))
)

export const remindNote = Atom.family((id: string) =>
  NotesApiClient.runtime.fn<{ readonly operation: string }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* NotesApiClient

      return yield* client.notes.remind({ params: { id }, payload }).pipe(endpointWrite([]))
    })
  ).pipe(Atom.setIdleTTL(0))
)

export const savePreferences = NotesApiClient.runtime.fn<typeof Preferences.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* NotesApiClient

    return yield* client.notes.preferences({ payload }).pipe(endpointWrite(noteKeys.workspace))
  })
)
`
