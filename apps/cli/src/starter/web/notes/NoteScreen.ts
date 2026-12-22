/**
 * The generated `web/src/features/notes/screens/NoteScreen.tsx`: one note with its actions and sharing.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `NoteScreen.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const noteScreen = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { QueryResult } from \"@envoyos/react/Requests\"",
      "import { useAtomRefresh, useAtomValue, useSession } from \"@envoyos/react/Runtime\"",
      "import { Link, useNavigate } from \"@tanstack/react-router\"",
      external,
      "import { Exit } from \"effect\"",
      "import { useState } from \"react\""
    ],
    [
      "import type { Note, Workspace } from \"../../../../../shared/Api.ts\"",
      local,
      "import { ConfirmButton } from \"../../../components/ConfirmButton.tsx\"",
      "import { LoadFailure } from \"../../../components/LoadFailure.tsx\"",
      "import { useWrite } from \"../../../hooks/useWrite.ts\"",
      "import { failureMessage } from \"../../../lib/failureMessage.ts\"",
      "import { SharingPanel } from \"../../sharing/components/SharingPanel.tsx\"",
      "import { deleteNote, noteAtom, workspaceAtom } from \"../atoms/notes.ts\"",
      "import { NoteEditor } from \"../components/NoteEditor.tsx\"",
      "import { RemindButton } from \"../components/RemindButton.tsx\""
    ]
  ) +
    `
export function NoteScreen({ id }: { readonly id: string }) {
  const workspace = useAtomValue(workspaceAtom)
  const note = useAtomValue(noteAtom(id))
  const retryWorkspace = useAtomRefresh(workspaceAtom)
  const retryNote = useAtomRefresh(noteAtom(id))
  const pending = <p role="status">Opening note…</p>

  return (
    <div className="flex flex-col gap-4">
      <Link to="/" className="text-sm underline">Back to notes</Link>
      <QueryResult
        result={workspace}
        pending={pending}
        failure={(cause) => <LoadFailure message={failureMessage(cause)} onRetry={retryWorkspace} />}
      >
        {(current) => (
          <QueryResult
            result={note}
            pending={pending}
            failure={(cause) => <LoadFailure message={failureMessage(cause)} onRetry={retryNote} />}
          >
            {(record) => <NoteDetail note={record} workspace={current} />}
          </QueryResult>
        )}
      </QueryResult>
    </div>
  )
}

function NoteDetail({ note, workspace }: {
  readonly note: typeof Note.Type
  readonly workspace: typeof Workspace.Type
}) {
  const [editing, setEditing] = useState(false)
  const remove = useWrite(deleteNote(note.id))
  const navigate = useNavigate()
  // Only the owner's private notes can be shared, and only on an installed app.
  const sharing = useSession()?.actor.kind === "owner" && workspace.name === "_private"

  if (editing) return <NoteEditor note={note} onDone={() => setEditing(false)} />

  return (
    <article className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold break-words">{note.title}</h2>
      <p className="whitespace-pre-wrap break-words">{note.content}</p>
      {workspace.writable && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
          {workspace.owner && <RemindButton id={note.id} />}
          <ConfirmButton
            label="Delete"
            question="Delete this note? Shared links stop working."
            confirm="Delete note"
            pending={remove.pending}
            onConfirm={() =>
              void remove.submit().then((exit) => {
                if (Exit.isSuccess(exit)) void navigate({ to: "/" })
              })}
          />
        </div>
      )}
      {remove.failure && <p role="alert">{remove.failure}</p>}
      {sharing && <SharingPanel id={note.id} />}
    </article>
  )
}
`
}
