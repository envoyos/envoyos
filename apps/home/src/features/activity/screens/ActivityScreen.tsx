/**
 * The activity timeline: what installed apps published, newest first, across every app.
 * @stability unstable
 * @since 0.0.1
 */
import { useNow } from "@envoyos/react/Browser"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { useFormat } from "@envoyos/ui/format-provider"
import { ActivityIcon, ChevronLeftIcon, RefreshCwIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"
import { useCallback, useEffect, useState } from "react"

import { activityPageAtom } from "../atoms/activity.ts"
import { ActivityRow } from "../components/ActivityRow.tsx"
import { byDay } from "../model/days.ts"

// What a page tells the timeline once it loaded or failed: where the next page starts, if there is one, and the day its
// last event fell on.
interface PageEnd {
  readonly next: string | null
  readonly day: string | undefined
}

const card = "panel-surface divide-y divide-divider overflow-hidden rounded-xl bg-panel shadow-card"

// `after` is the day the page before ended on, so a day that runs over a page keeps one heading.
function Page({ cursor, first, after, report }: {
  readonly cursor: string
  readonly first: boolean
  readonly after: string | undefined
  readonly report: (cursor: string, end: PageEnd) => void
}) {
  const atom = activityPageAtom(cursor)
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const format = useFormat()
  const now = useNow(60000).getTime()
  const loaded = AsyncResult.isSuccess(result) ? result.value : undefined
  const last = loaded?.rows.at(-1)
  const day = last && format.dayKey(last.event.occurred)
  const next = loaded ? loaded.next ?? null : AsyncResult.isFailure(result) ? null : undefined

  useEffect(() => {
    if (next !== undefined) report(cursor, { next, day })
  }, [cursor, next, day, report])

  if (AsyncResult.isInitial(result)) return first ? <Loading /> : null
  if (!loaded) {
    return (
      <div role="alert">
        <Empty
          level={2}
          icon={<RefreshCwIcon />}
          title="Couldn’t load activity"
          description="Check your connection and try again."
          actions={<Button variant="secondary" onClick={retry}>Try again</Button>}
        />
      </div>
    )
  }
  if (first && loaded.rows.length === 0) {
    return (
      <div className={card}>
        <Empty
          level={2}
          icon={<ActivityIcon />}
          title="Nothing yet"
          description="What you do in your apps shows up here."
        />
      </div>
    )
  }

  const today = format.dayKey(now)
  const yesterday = format.dayKey(now - 86_400_000)

  return byDay(loaded.rows, (at) => format.dayKey(at)).map((group) => (
    <section key={group.day} className="grid gap-2.5">
      {group.day !== after && (
        <h2 className="px-1 text-[13px] leading-5 font-medium text-ink">
          {group.day === today
            ? "Today"
            : group.day === yesterday
            ? "Yesterday"
            : format.weekday(group.at, "long") + ", " + format.date(group.at)}
        </h2>
      )}
      <ul className={card}>
        {group.rows.map(({ event, resolution }) => (
          <ActivityRow key={event.id} event={event} resolution={resolution} />
        ))}
      </ul>
    </section>
  ))
}

function Loading() {
  return (
    <div role="status" className="grid gap-2.5">
      <span className="sr-only">Loading activity…</span>
      <SkeletonBox height={12} width={56} className="mx-1 my-1" />
      <div className={card}>
        {["45%", "60%", "38%", "52%"].map((width) => (
          <div key={width} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <SkeletonBox height={28} width={28} radius={8} />
            <div className="grid flex-1 gap-2">
              <SkeletonBox height={11} width={width} />
              <SkeletonBox height={9} width="28%" />
            </div>
          </div>
        ))}
      </div>
    </div>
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
  const [ends, setEnds] = useState<ReadonlyMap<string, PageEnd>>(new Map())
  const report = useCallback((cursor: string, end: PageEnd) => {
    setEnds((current) => {
      const known = current.get(cursor)

      return known?.next === end.next && known.day === end.day ? current : new Map(current).set(cursor, end)
    })
  }, [])
  const next = ends.get(cursors.at(-1) ?? "")?.next
  // One button follows the list and stays while the next page loads, so it keeps keyboard focus.
  const loading = cursors.length > 1 && next === undefined

  return (
    // The timeline's utilities apply inside `data-shell`, not on the element that carries it.
    <main data-shell="">
      <div className="mx-auto grid min-h-dvh w-full max-w-2xl content-start gap-6 px-4 py-6 text-[13px] sm:px-6 sm:py-10">
        <header className="grid justify-items-start gap-2">
          <a
            href={desktop}
            className="focus-ring -ms-1 inline-flex h-7 items-center gap-1 rounded-md pe-2 text-fg-muted transition-colors hover:text-ink"
          >
            <ChevronLeftIcon size={16} />Desktop
          </a>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Activity</h1>
        </header>
        {cursors.map((cursor, index) => (
          <Page
            key={cursor}
            cursor={cursor}
            first={index === 0}
            after={index === 0 ? undefined : ends.get(cursors[index - 1] ?? "")?.day}
            report={report}
          />
        ))}
        {(typeof next === "string" || loading) && (
          <div className="flex justify-center">
            <Button variant="secondary" loading={loading} onClick={() => next && setCursors([...cursors, next])}>
              Show older
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}
