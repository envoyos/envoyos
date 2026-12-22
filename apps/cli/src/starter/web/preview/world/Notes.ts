/**
 * The generated `web/src/preview/world/notes.ts`: the notes slice of the preview's world.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/world/notes.ts`.
 * @internal
 */
export const notesWorld = `import type { Availability } from "@envoyos/sdk/Capability"

import type { Note } from "../../../../shared/Api.ts"
import { type Cast, recordId } from "../cast.ts"

export type StoredNote = typeof Note.Type & { readonly workspace: string }

export type ReminderState = (typeof Availability.Type)["_tag"]

export interface NotesSlice {
  readonly notes: ReadonlyArray<StoredNote>
  // "principal:workspace" for every person who turned on the compact view of a list.
  readonly compact: ReadonlyArray<string>
  readonly reminders: ReminderState
}

export const makeNotes = (cast: Cast): NotesSlice => ({
  notes: cast.notes.map(({ serial, ...note }) => ({ id: recordId(serial), ...note })),
  compact: [],
  reminders: "Available"
})

export const notesIn = (slice: NotesSlice, workspace: string) =>
  slice.notes.filter((note) => note.workspace === workspace)

const pageSize = 20

// The server's page: newest first, 20 at a time, the cursor being the last id of the page.
export const pageOf = (slice: NotesSlice, workspace: string, before?: string) => {
  const newest = notesIn(slice, workspace)
    .filter((note) => before === undefined || note.id < before)
    .sort((left, right) => left.id < right.id ? 1 : -1)
  const items = newest.slice(0, pageSize).map(({ workspace: _, ...note }) => note)

  return { items, next: newest.length > pageSize ? items[pageSize - 1]!.id : null }
}
`
