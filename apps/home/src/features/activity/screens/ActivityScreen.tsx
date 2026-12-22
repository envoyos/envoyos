/**
 * The activity timeline: what installed apps published, newest first, across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { activityPageAtom } from "../atoms/activity.ts"
import { ActivityRow } from "../components/ActivityRow.tsx"

function Page({ cursor, first, more }: {
  readonly cursor: string
  readonly first: boolean
  readonly more: ((next: string) => void) | undefined
}) {
  const atom = activityPageAtom(cursor)
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)

  if (AsyncResult.isInitial(result)) {
    return <p role="status" className="py-6 text-sm text-fg-muted">Loading activity…</p>
  }
  if (AsyncResult.isFailure(result)) {
    return (
      <div role="alert" className="flex items-center gap-3 py-6 text-sm">
        Couldn’t load activity.<Button size="sm" onClick={retry}>Retry</Button>
      </div>
    )
  }

  const { rows, next } = result.value
  if (first && rows.length === 0) {
    return <p className="py-6 text-sm text-fg-muted">Nothing yet. What your apps record shows here as it happens.</p>
  }

  return (
    <>
      <ul className="divide-y divide-hairline">
        {rows.map(({ event, resolution }) => <ActivityRow key={event.id} event={event} resolution={resolution} />)}
      </ul>
      {next && more && (
        <div className="flex justify-center py-4">
          <Button onClick={() => more(next)}>Show older</Button>
        </div>
      )}
    </>
  )
}

/**
 * The timeline. `desktop` is the address back to the desktop.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityScreen({ desktop }: { readonly desktop: string }) {
  const [cursors, setCursors] = useState<ReadonlyArray<string>>([""])

  return (
    <main data-shell="" className="mx-auto grid min-h-dvh w-full max-w-3xl content-start gap-4 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Activity</h1>
        <a href={desktop} className="text-sm text-accent underline-offset-2 hover:underline">Back to the desktop</a>
      </header>
      <div>
        {cursors.map((cursor, index) => (
          <Page
            key={cursor}
            cursor={cursor}
            first={index === 0}
            more={index === cursors.length - 1 ? (next) => setCursors([...cursors, next]) : undefined}
          />
        ))}
      </div>
    </main>
  )
}
