/**
 * The generated `web/src/preview/actions/notes.ts`: the pure transitions of the notes slice.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/actions/notes.ts`.
 * @internal
 */
export const notesActions = `import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { recordId } from "../cast.ts"
import type { ReminderState } from "../world/notes.ts"
import type { World } from "../world/world.ts"

const note = (id: string, name: string) => ({ resource: "note", id, name })

const exists = (world: World, id: string) => world.notes.some((candidate) => candidate.id === id)

// The new note takes the next serial, so the handler finds it as \`recordId(world.serial)\`.
export const createNote = Store.defineAction(
  "notes.create",
  (world: World, workspace: string, title: string, content: string) => {
    const id = recordId(world.serial + 1)

    return Store.change(
      { ...world, serial: world.serial + 1, notes: [...world.notes, { id, workspace, title, content }] },
      note(id, "note.created")
    )
  }
)

export const updateNote = Store.defineAction(
  "notes.update",
  (world: World, id: string, title: string, content: string) =>
    exists(world, id)
      ? Store.change(
        { ...world, notes: world.notes.map((current) => current.id === id ? { ...current, title, content } : current) },
        note(id, "note.updated")
      )
      : Result.fail(new Missing())
)

// Deleting a note ends its links too, as the real app's cascade does.
export const removeNote = Store.defineAction("notes.remove", (world: World, id: string) =>
  exists(world, id)
    ? Store.change(
      {
        ...world,
        notes: world.notes.filter((current) => current.id !== id),
        shares: world.shares.filter((share) => share.note !== id)
      },
      note(id, "note.deleted")
    )
    : Result.fail(new Missing()))

export const setCompact = Store.defineAction(
  "notes.compact",
  (world: World, principal: string, workspace: string, compact: boolean) => {
    const key = principal + ":" + workspace
    const others = world.compact.filter((current) => current !== key)

    return Store.change(
      { ...world, compact: compact ? [...others, key] : others },
      { resource: "workspace", id: workspace, name: "workspace.changed" }
    )
  }
)

export const setReminders = Store.defineAction(
  "notes.reminders",
  (world: World, reminders: ReminderState) =>
    Store.change({ ...world, reminders }, { resource: "reminders", id: "review", name: "reminders.changed" })
)

export const notesActions = [createNote, updateNote, removeNote, setCompact, setReminders]
`
