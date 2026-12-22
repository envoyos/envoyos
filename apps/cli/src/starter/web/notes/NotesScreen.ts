/**
 * The generated `web/src/features/notes/screens/NotesScreen.tsx`: the list, its editor and its settings.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `NotesScreen.tsx` of the notes feature.
 * @internal
 */
export const notesScreen = `import { QueryResult } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"

import { LoadFailure } from "../../../components/LoadFailure.tsx"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { workspaceAtom } from "../atoms/notes.ts"
import { NoteEditor } from "../components/NoteEditor.tsx"
import { NoteList } from "../components/NoteList.tsx"
import { WorkspaceBar } from "../components/WorkspaceBar.tsx"

export function NotesScreen() {
  const workspace = useAtomValue(workspaceAtom)
  const retry = useAtomRefresh(workspaceAtom)

  return (
    <QueryResult
      result={workspace}
      pending={<p role="status">Opening notes…</p>}
      failure={(cause) => <LoadFailure message={failureMessage(cause)} onRetry={retry} />}
    >
      {(current) => (
        <>
          <WorkspaceBar workspace={current} />
          {current.writable && <NoteEditor />}
          <NoteList compact={current.compact} writable={current.writable} />
        </>
      )}
    </QueryResult>
  )
}
`
