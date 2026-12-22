/**
 * The generated `web/src/routes/_app/index.tsx`: the notes list.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `routes/_app/index.tsx`.
 * @internal
 */
export const notesRoute = `import { createFileRoute } from "@tanstack/react-router"

import { notesPageAtom, workspaceAtom } from "../../features/notes/atoms/notes.ts"
import { NotesScreen } from "../../features/notes/screens/NotesScreen.tsx"

export const Route = createFileRoute("/_app/")({
  // Start the reads without waiting. The screen shows their pending and failure states.
  loader: ({ context }) => {
    context.registry.get(workspaceAtom)
    context.registry.get(notesPageAtom(""))
  },
  component: NotesScreen
})
`
