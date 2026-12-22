/**
 * The generated `web/src/preview/panel/NotesSection.tsx`: the panel's controls for notes and reminders.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/panel/NotesSection.tsx`.
 * @internal
 */
export const notesSection = `import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { dispatchAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useState } from "react"

import { createNote, removeNote, setReminders } from "../actions/notes.ts"
import { sharedList } from "../cast.ts"
import type { ReminderState } from "../world/notes.ts"
import type { World } from "../world/world.ts"

const reminderStates: ReadonlyArray<{ readonly value: ReminderState; readonly label: string }> = [
  { value: "Available", label: "Available" },
  { value: "Disabled", label: "Turned off by the owner" },
  { value: "NotConfigured", label: "No notification channel" },
  { value: "Denied", label: "Grant not given" },
  { value: "Expired", label: "Grant expired" },
  { value: "QuotaExceeded", label: "Quota used up" },
  { value: "Unavailable", label: "Service down" }
]

export function NotesSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const [chosen, pick] = useState<string | undefined>()
  const reminders = useAtomSet(dispatchAtom("notes.reminders"))
  // A deleted note leaves the list, so the pick falls back to the first one left.
  const picked = world.notes.find((note) => note.id === chosen)?.id ?? world.notes[0]?.id

  return (
    <>
      <Group title="Notes" hint="A note added here appears in the open list at once.">
        <Act entry={createNote("_private", "Note from the panel", "Added from the preview panel.")}>
          Add a private note
        </Act>
        <Act entry={createNote(sharedList, "Shared note from the panel", "")}>Add a note to {sharedList}</Act>
        <RecordPicker
          label="Note"
          records={world.notes}
          id={(note) => note.id}
          describe={(note) => note.title + (note.workspace === "_private" ? "" : " (" + note.workspace + ")")}
          value={picked}
          onChange={pick}
        />
        {picked && <Act entry={removeNote(picked)} tone="danger">Delete it</Act>}
      </Group>
      <Group title="Reminders" hint="Open a private note to see the Remind button follow this state.">
        <Choice
          label="Reminders"
          value={world.reminders}
          options={reminderStates}
          onChange={(state) => reminders(setReminders(state))}
        />
      </Group>
    </>
  )
}
`
