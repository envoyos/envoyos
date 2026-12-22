/**
 * The example's panel: one section of its own beside the kit's. An app's section reads the world through `stateAtom`
 * and changes it only by dispatching actions.
 */
import { useAtomValue } from "@effect/atom-react"
import { useState } from "react"

import { Pages } from "../../src/Pages.tsx"
import type { Section } from "../../src/Panel.tsx"
import { stateAtom, worldOf } from "../../src/PanelAtoms.ts"
import { Act, Group, RecordPicker } from "../../src/PanelControls.tsx"
import {
  LiveSection,
  NetworkSection,
  PasskeySection,
  ScenarioSection,
  SessionSection
} from "../../src/PanelSections.tsx"
import { archiveNote, createNote } from "./actions.ts"
import { pages } from "./pages.ts"
import type { World } from "./world.ts"

export function NotesSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const open = world.notes.filter((note) => !note.archived)
  const [chosen, pick] = useState<string | undefined>()
  // An archived note leaves the list, so the pick falls back to the first open one.
  const picked = open.find((note) => note.id === chosen)?.id ?? open[0]?.id

  return (
    <Group title="Notes" hint="A new note appears in the list at once, through the live stream.">
      <Act entry={createNote("note-" + (world.notes.length + 1), "Untitled")}>Add a note</Act>
      <RecordPicker
        label="Note"
        records={open}
        id={(note) => note.id}
        describe={(note) => note.title}
        value={picked}
        onChange={pick}
      />
      {picked && <Act entry={archiveNote(picked)} tone="danger">Archive it</Act>}
    </Group>
  )
}

export const sections: ReadonlyArray<Section> = [
  { id: "scenario", label: "Scenario", Component: ScenarioSection },
  { id: "pages", label: "Go to", Component: () => <Pages pages={pages} /> },
  { id: "notes", label: "Notes", Component: NotesSection },
  { id: "session", label: "Session", Component: SessionSection },
  { id: "network", label: "Network", Component: NetworkSection },
  { id: "live", label: "Live", Component: LiveSection },
  { id: "passkeys", label: "Passkeys", Component: PasskeySection }
]
