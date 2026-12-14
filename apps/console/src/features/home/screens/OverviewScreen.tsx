/**
 * Overview view.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight } from "@envoyos/ui/icons"

import { Collection } from "../../../components/Collection.tsx"
import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementScope, measurementValue } from "../../../lib/measurements.ts"
import { type Entry, keyOf, title } from "../../../lib/records.ts"
import { type Page, pages } from "../../shell/model/pages.ts"
import { SetupChecklist } from "../components/SetupChecklist.tsx"

function Samples({ rows, href, since }: { since: string; rows: ReadonlyArray<Entry>; href: (page: Page) => string }) {
  if (!rows.length) return null

  return (
    <section
      className="grid @min-[450px]:grid-cols-2 gap-2 p-3.5 @min-[800px]:grid-cols-3 @min-[720px]:gap-2.5 @min-[720px]:p-[22px]"
      aria-label="System health"
    >
      {rows.map((row) => {
        const target = pages.find(([key]) => key === row.id)?.[0] ?? "metrics"
        const values = Object.entries(row.values ?? {}).slice(0, 3)

        return (
          <a
            className="min-w-0 flex flex-col p-3 @min-[720px]:p-4 rounded-lg border border-hairline bg-linear-to-br from-panel to-bg text-xs text-fg-muted hover:border-icon-muted wrap-anywhere"
            key={keyOf(row)}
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
              <MetricTrend row={row} since={since} />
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
      })}
    </section>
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
  const { result, refresh } = useQuery(screen.operator.list({ ...screen.view, page: "runs", id: "", before: "" }))

  return (
    <>
      <SetupChecklist />
      <Samples rows={screen.rows} href={screen.href} since={screen.view.since} />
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
