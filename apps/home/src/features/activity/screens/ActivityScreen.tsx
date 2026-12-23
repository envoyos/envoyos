/**
 * The activity timeline: what installed apps published, newest first, across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { AsyncResult } from "effect/reactivity"
import { useCallback, useEffect, useState } from "react"

import { activityPageAtom } from "../atoms/activity.ts"
import { ActivityRow } from "../components/ActivityRow.tsx"

// Each page reports the cursor of the page after it: `undefined` while it loads, `null` when it is the last or failed.
function Page({ cursor, first, report }: {
  readonly cursor: string
  readonly first: boolean
  readonly report: (cursor: string, next: string | null) => void
}) {
  const atom = activityPageAtom(cursor)
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const next = AsyncResult.isSuccess(result)
    ? result.value.next ?? null
    : AsyncResult.isFailure(result)
    ? null
    : undefined

  useEffect(() => {
    if (next !== undefined) report(cursor, next)
  }, [cursor, next, report])

  if (AsyncResult.isInitial(result)) {
    return first ? <p role="status" className="py-6 text-sm text-fg-muted">Loading activity…</p> : null
  }
  if (AsyncResult.isFailure(result)) {
    return (
      <div role="alert" className="flex items-center gap-3 py-6 text-sm">
        Couldn’t load activity.<Button size="sm" onClick={retry}>Retry</Button>
      </div>
    )
  }

  const { rows } = result.value
  if (first && rows.length === 0) {
    return <p className="py-6 text-sm text-fg-muted">Nothing yet. What your apps record shows here as it happens.</p>
  }

  return (
    <ul className="divide-y divide-hairline">
      {rows.map(({ event, resolution }) => <ActivityRow key={event.id} event={event} resolution={resolution} />)}
    </ul>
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
  const [ends, setEnds] = useState<ReadonlyMap<string, string | null>>(new Map())
  const report = useCallback((cursor: string, next: string | null) => {
    setEnds((current) => current.get(cursor) === next ? current : new Map(current).set(cursor, next))
  }, [])
  const last = cursors.at(-1) ?? ""
  const next = ends.get(last)
  // One button follows the list and stays while the next page loads, so it keeps keyboard focus.
  const loading = cursors.length > 1 && next === undefined

  return (
    <main data-shell="" className="mx-auto grid min-h-dvh w-full max-w-3xl content-start gap-4 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold tracking-tight">Activity</h1>
        <a href={desktop} className="text-sm text-accent underline-offset-2 hover:underline">Back to the desktop</a>
      </header>
      <div>
        {cursors.map((cursor, index) => <Page key={cursor} cursor={cursor} first={index === 0} report={report} />)}
        {(typeof next === "string" || loading) && (
          <div className="flex justify-center py-4">
            <Button loading={loading} onClick={() => next && setCursors([...cursors, next])}>Show older</Button>
          </div>
        )}
      </div>
    </main>
  )
}
