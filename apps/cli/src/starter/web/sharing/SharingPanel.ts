/**
 * The generated `web/src/features/sharing/components/SharingPanel.tsx`: review and create links to one note.
 * @stability unstable
 * @since 0.0.1
 */
import { button, imports } from "../Imports.ts"

/**
 * The generated `SharingPanel.tsx` of the sharing feature. With `system`, it uses the `@envoyos/ui` kit.
 * @internal
 */
export const sharingPanel = (system: boolean) => {
  const { external, local } = button(system, "../../../")

  return imports(
    [
      "import { QueryResult } from \"@envoyos/react/Requests\"",
      "import { useAtomRefresh, useAtomValue } from \"@envoyos/react/Runtime\"",
      external,
      "import { useState } from \"react\""
    ],
    [
      local,
      "import { LoadFailure } from \"../../../components/LoadFailure.tsx\"",
      "import { failureMessage } from \"../../../lib/failureMessage.ts\"",
      "import { reviewAtom } from \"../atoms/sharing.ts\"",
      "import { sharingFailures } from \"../model/shareForm.ts\"",
      "import { ShareEditor } from \"./ShareEditor.tsx\"",
      "import { ShareList } from \"./ShareList.tsx\""
    ]
  ) +
    `
// The review reads the note as recipients will see it, so it loads only when the owner opens Share.
export function SharingPanel({ id }: { readonly id: string }) {
  const [open, setOpen] = useState(false)

  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Share</Button>

  return <SharingReview note={id} onClose={() => setOpen(false)} />
}

function SharingReview({ note, onClose }: { readonly note: string; readonly onClose: () => void }) {
  const review = useAtomValue(reviewAtom(note))
  const retry = useAtomRefresh(reviewAtom(note))

  return (
    <section aria-label="Share note" className="flex flex-col gap-4 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Share this note</h2>
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
      <QueryResult
        result={review}
        pending={<p role="status">Checking links…</p>}
        failure={(cause) => <LoadFailure message={failureMessage(cause, sharingFailures)} onRetry={retry} />}
      >
        {({ view, shares }) => (
          <>
            <h3 className="font-semibold">Active links</h3>
            <ShareList note={note} shares={shares} />
            <h3 className="font-semibold">What recipients see</h3>
            <div className="rounded-md border p-3">
              <p className="font-semibold break-words">{view.title}</p>
              <p className="whitespace-pre-wrap break-words">{view.content}</p>
            </div>
            <ShareEditor note={note} revision={view.revision} />
          </>
        )}
      </QueryResult>
    </section>
  )
}
`
}
