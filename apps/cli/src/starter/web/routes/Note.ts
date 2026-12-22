/**
 * The generated `web/src/routes/_app/notes/$noteId.tsx`: one note.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `routes/_app/notes/$noteId.tsx`.
 * @internal
 */
export const noteRoute = `import { createFileRoute } from "@tanstack/react-router"

import { noteAtom, workspaceAtom } from "../../../features/notes/atoms/notes.ts"
import { NoteScreen } from "../../../features/notes/screens/NoteScreen.tsx"

export const Route = createFileRoute("/_app/notes/$noteId")({
  loader: ({ context, params }) => {
    context.registry.get(workspaceAtom)
    context.registry.get(noteAtom(params.noteId))
  },
  component: NoteRoute
})

function NoteRoute() {
  const { noteId } = Route.useParams()

  return <NoteScreen id={noteId} />
}
`
