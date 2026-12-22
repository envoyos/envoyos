/**
 * The generated `web/src/features/notes/components/NoteList.tsx`: the notes of the current list, page by page.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `NoteList.tsx` of the notes feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const noteList = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { QueryResult } from \"@envoyos/react/Requests\"",
      "import { useAtomRefresh, useAtomValue } from \"@envoyos/react/Runtime\"",
      "import { Link } from \"@tanstack/react-router\"",
      external,
      "import { useState } from \"react\""
    ],
    [
      local,
      "import { LoadFailure } from \"../../../components/LoadFailure.tsx\"",
      "import { failureMessage } from \"../../../lib/failureMessage.ts\"",
      "import { notesPageAtom } from \"../atoms/notes.ts\""
    ]
  ) +
    `
// Each loaded page keeps its own atom, so a write refreshes every page in place.
export function NoteList({ compact, writable }: { readonly compact: boolean; readonly writable: boolean }) {
  const [cursors, setCursors] = useState<ReadonlyArray<string>>([""])

  return (
    <section aria-label="Notes" className="flex flex-col gap-4">
      {cursors.map((before, index) => (
        <NotePage
          key={before}
          before={before}
          compact={compact}
          writable={writable}
          onMore={index === cursors.length - 1 ? (next) => setCursors([...cursors, next]) : undefined}
        />
      ))}
    </section>
  )
}

function NotePage({ before, compact, writable, onMore }: {
  readonly before: string
  readonly compact: boolean
  readonly writable: boolean
  readonly onMore?: (next: string) => void
}) {
  const page = useAtomValue(notesPageAtom(before))
  const retry = useAtomRefresh(notesPageAtom(before))

  return (
    <QueryResult
      result={page}
      pending={<p role="status">Loading notes…</p>}
      failure={(cause) => <LoadFailure message={failureMessage(cause)} onRetry={retry} />}
    >
      {({ items, next }) => (
        <>
          {before === "" && items.length === 0 && (
            <p>{writable ? "No notes yet. Write your first note above." : "No notes yet."}</p>
          )}
          {items.map((note) => (
            <article key={note.id} className="flex flex-col gap-1 border-t pt-3">
              <Link to="/notes/$noteId" params={{ noteId: note.id }} className="font-semibold break-words">
                {note.title}
              </Link>
              {!compact && <p className="whitespace-pre-wrap break-words">{note.content}</p>}
            </article>
          ))}
          {next && onMore && <Button variant="secondary" onClick={() => onMore(next)}>Load more</Button>}
        </>
      )}
    </QueryResult>
  )
}
`
}
