/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { elapsedSeconds } from "../../../lib/elapsed.ts"
import { display, keyOf, title } from "../../../lib/records.ts"
import { WorkerPolicies } from "../components/WorkerPolicies.tsx"

function QueueAge() {
  const { rows, href } = useScreen()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)

    return () => window.clearInterval(timer)
  }, [])

  const waiting = rows.filter((row) =>
    (row.status === "queued" || row.status === "waiting_capacity" || row.status === "retrying") &&
    typeof row.created === "number" && (typeof row.due !== "number" || row.due <= now)
  )
  const oldest = waiting.toSorted((left, right) => Number(left.created) - Number(right.created))[0]

  if (!oldest) return null

  return (
    <section className="mx-3 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline p-4 @min-[720px]:mx-[22px]">
      <div className="min-w-0 flex-1">
        <h2 className="text-xs text-fg-muted">Oldest pending job</h2>
        <a
          data-record=""
          href={href("runs", keyOf(oldest))}
          className="mt-1 block truncate font-medium hover:underline"
        >
          {title(oldest)}
        </a>
      </div>
      <div className="text-right tabular-nums">
        <p className="font-medium">
          {elapsedSeconds(Math.max(0, now - Number(oldest.created)) / 1000)} since submission
        </p>
        <p className="text-xs text-fg-muted">{display("created", oldest.created)}</p>
      </div>
    </section>
  )
}

/**
 * Show waiting and active runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  const screen = useScreen()
  return (
    <>
      <WorkerPolicies />
      {screen.rows.length > 0 && <QueueAge />}
      <Collection {...screen} />
    </>
  )
}
