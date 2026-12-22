/**
 * The generated `web/src/preview/panel/SharingSection.tsx`: the panel's controls for a note's links.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/panel/SharingSection.tsx`.
 * @internal
 */
export const sharingSection = `import { useAtomValue } from "@effect/atom-react"
import { stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Group, RecordPicker } from "@envoyos/preview/PanelControls"
import { useState } from "react"

import { commentOnShare, publishShare, revokeShare } from "../actions/sharing.ts"
import { notesIn } from "../world/notes.ts"
import { linkLifetime } from "../world/sharing.ts"
import type { World } from "../world/world.ts"

export function SharingSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const privateNotes = notesIn(world, "_private")
  const [chosenNote, pickNote] = useState<string | undefined>()
  const [chosenShare, pickShare] = useState<string | undefined>()
  const note = privateNotes.find((current) => current.id === chosenNote)?.id ?? privateNotes[0]?.id
  const share = world.shares.find((current) => current.id === chosenShare)?.id ?? world.shares[0]?.id
  const titleOf = (id: string) => world.notes.find((current) => current.id === id)?.title ?? id

  return (
    <>
      <Group title="New link" hint="Open the note and choose Share to see its links.">
        <RecordPicker
          label="Note"
          records={privateNotes}
          id={(current) => current.id}
          describe={(current) => current.title}
          value={note}
          onChange={pickNote}
        />
        {note && (
          <Act entry={publishShare(note, false, world.now + linkLifetime, ["preview", "comment"])}>Share it</Act>
        )}
      </Group>
      <Group title="Links" hint="A recipient's comment shows in the note's Share panel.">
        <RecordPicker
          label="Link"
          records={world.shares}
          id={(current) => current.id}
          describe={(current) => titleOf(current.note) + ", " + current.comments.length + " comments"}
          value={share}
          onChange={pickShare}
        />
        {share && <Act entry={commentOnShare(share, "Thanks, this helps.")}>Add a comment</Act>}
        {share && <Act entry={revokeShare(share)} tone="danger">Revoke the link</Act>}
      </Group>
    </>
  )
}
`
