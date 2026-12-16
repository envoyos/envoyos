/**
 * Overview view.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { useNow } from "@envoyos/react/Browser"
import { useQuery } from "@envoyos/react/Requests"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight } from "@envoyos/ui/icons"
import { Cause, Option, Predicate } from "effect"
import { lazy, Suspense, useEffect, useState } from "react"

import { sampleAtom } from "../../../atoms/samples.ts"
import { Collection } from "../../../components/Collection.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementScope, measurementValue } from "../../../lib/measurements.ts"
import { type Entry, keyOf, title } from "../../../lib/records.ts"
import { pages } from "../../shell/model/pages.ts"

const SetupChecklist = lazy(() =>
  import("../components/SetupChecklist.tsx").then(({ SetupChecklist }) => ({ default: SetupChecklist }))
)
const MetricTrend = lazy(() =>
  import("../../../components/MetricTrend.tsx").then(({ MetricTrend }) => ({ default: MetricTrend }))
)

function Reading({ row }: { row: Entry }) {
  const { view: { since }, href } = useScreen()
  const target = pages.find(([key]) => key === row.id)?.[0] ?? "metrics"
  const values = Object.entries(row.values ?? {}).slice(0, 3)

  return (
    <a
      className="min-w-0 flex flex-col p-3 @min-[720px]:p-4 rounded-lg border border-hairline bg-linear-to-br from-panel to-bg text-xs text-fg-muted hover:border-icon-muted wrap-anywhere"
      href={href(target)}
    >
      <header className="flex items-center justify-between gap-1 text-fg font-medium text-[13px] capitalize mb-3">
        {title(row)}
        <ArrowUpRight size={14} />
      </header>
      {values.length && row.freshness !== "unavailable" ?
        (
          <dl className="grid gap-1">
            {values.map(([key, value], index) => (
              <div
                key={key}
                className={index === 0
                  ? "flex flex-wrap items-baseline gap-x-2 mb-1"
                  : "flex justify-between gap-2"}
              >
                <dt>{measurementName(key)}</dt>
                <dd
                  className={index === 0
                    ? "order-first text-[21px] tracking-tight font-[520] tabular-nums text-ink"
                    : "tabular-nums text-fg"}
                  title={key.endsWith("_bytes") && typeof value === "number"
                    ? value.toLocaleString() + " bytes"
                    : undefined}
                >
                  {measurementValue(key, value)}
                </dd>
              </div>
            ))}
          </dl>
        ) :
        <p>No reading available</p>}
      <div className="mt-auto">
        <Suspense fallback={null}>
          <MetricTrend row={row} since={since} />
        </Suspense>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-1 pt-3 text-[11px]">
        {row.freshness === "current" && measurementScope(row, since)}
        {row.freshness !== "current" && <Status row={row} />}
        {typeof row.collectedAt === "number" && (
          <time className="ml-auto">{new Date(row.collectedAt).toLocaleTimeString()}</time>
        )}
      </footer>
    </a>
  )
}

const panels = ["health", "infrastructure", "database", "workflows", "storage", "errors"] as const

function Panel({ name }: { name: typeof panels[number] }) {
  const { view, operator } = useScreen()
  const result = useAtomValue(sampleAtom(name, view.since))

  useEffect(() => {
    if (
      result._tag === "Failure" &&
      Predicate.isTagged(Option.getOrUndefined(Cause.findErrorOption(result.cause)), "Unauthorized")
    ) operator.runtime.revoke()
  }, [result, operator])

  if (result._tag === "Initial") return <p role="status" className="p-4">Loading {name}…</p>
  const row = result._tag === "Success"
    ? { id: name, name, ...result.value }
    : { id: name, name, freshness: "unavailable" }
  return <Reading row={row} />
}

function Snapshot() {
  const launch = useLaunch()
  const sample = launch?.session.summary
  const now = useNow(30000).getTime()

  if (!sample) return null
  const minutes = Math.max(0, Math.floor((now - sample.sampledAt) / 60000))
  const latest = sample.latestAt === null ? undefined : new Date(sample.latestAt).toLocaleString()
  return (
    <p className="text-sm text-fg-muted">
      {sample.recent ? sample.unread + " unread among the latest " + sample.recent + " inbox items" : "Inbox empty"}
      {latest && " · Last activity " + latest} · {minutes ? "Checked " + minutes + " min ago" : "Just checked"}
    </p>
  )
}

/**
 * Show system readings above recent runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OverviewScreen() {
  const screen = useScreen()
  const [diagnostics, expand] = useState(screen.operator.preview)
  const [setup, show] = useState(screen.operator.preview)
  const { result, refresh } = useQuery(screen.operator.list({ ...screen.view, page: "runs", id: "", before: "" }))

  return (
    <>
      <section aria-label="System health" className="flex flex-wrap items-center gap-3 p-4">
        <Snapshot />
        <Button size="sm" variant="secondary" aria-expanded={diagnostics} onClick={() => expand(!diagnostics)}>
          {diagnostics ? "Hide diagnostics" : "Show diagnostics"}
        </Button>
        <Button size="sm" variant="secondary" aria-expanded={setup} onClick={() => show(!setup)}>
          {setup ? "Hide setup" : "Review setup"}
        </Button>
      </section>
      {setup && (
        <Suspense fallback={<p role="status">Loading setup…</p>}>
          <SetupChecklist />
        </Suspense>
      )}
      {diagnostics && (
        <section
          className="grid @min-[450px]:grid-cols-2 gap-2 p-3.5 @min-[800px]:grid-cols-3 @min-[720px]:gap-2.5 @min-[720px]:p-[22px]"
          aria-label="Diagnostic readings"
        >
          {screen.operator.preview
            ? screen.rows.map((row) => <Reading key={keyOf(row)} row={row} />)
            : panels.map((name) => <Panel key={name} name={name} />)}
        </section>
      )}
      {result._tag === "Success" ?
        <Collection {...screen} rows={result.value.slice(0, 12)} /> :
        result._tag === "Initial" ?
        <p role="status" className="p-5 text-fg-muted">Loading recent runs…</p> :
        (
          <div role="alert" className="flex items-center gap-3 p-5 text-fg-muted">
            Recent runs unavailable.
            <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        )}
    </>
  )
}
