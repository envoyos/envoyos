import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { Collection } from "../../../components/Collection.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"

function byApplication(rows: ReadonlyArray<Entry>) {
  const totals = new Map<string, { tokens: number; requests: number }>()
  for (const row of rows) {
    const app = String(row.app ?? "system")
    const item = totals.get(app) ?? { tokens: 0, requests: 0 }
    item.tokens += Number(row.tokens ?? 0)
    item.requests += Number(row.requests ?? 0)
    totals.set(app, item)
  }
  return [...totals].map(([app, counts]) => ({ app, ...counts }))
}

/** @stability unstable */
export function UsageScreen() {
  const screen = useScreen()
  const [metric, setMetric] = useState<"tokens" | "requests">("tokens")
  const [recent, setRecent] = useState(false)
  const summary = screen.rows.filter((row) => typeof row.requests === "number")
  const requests = screen.rows.filter((row) => typeof row.requests !== "number")
  const apps = byApplication(summary).sort((a, b) => b[metric] - a[metric])
  const total = apps.reduce((sum, item) => sum + item[metric], 0)
  const history = recent && requests.length > 0
  return (
    <>
      {apps.length > 0 && (
        <section
          aria-label="Usage by application"
          className="m-3 @min-[720px]:mx-[22px] rounded-lg border border-hairline p-4"
        >
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs text-fg-muted">All-time {metric}</h2>
              <strong className="text-2xl font-medium tracking-tight tabular-nums">{total.toLocaleString()}</strong>
            </div>
            <div className="flex gap-1">
              {(["tokens", "requests"] as const).map((key) => (
                <Button
                  size="sm"
                  key={key}
                  variant={key === metric ? "secondary" : "ghost"}
                  aria-pressed={key === metric}
                  onClick={() => setMetric(key)}
                >
                  {key === "tokens" ? "Tokens" : "Requests"}
                </Button>
              ))}
            </div>
          </header>
          <div className="grid gap-3 text-xs tabular-nums">
            {apps.map((item) => {
              const share = total ? item[metric] / total : 0
              return (
                <div
                  key={item.app}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] @min-[520px]:grid-cols-[minmax(0,9rem)_1fr_7rem_4rem] gap-x-3 gap-y-1.5 items-center"
                >
                  <AppLink app={item.app} />
                  <div className="h-2 rounded-full bg-hover overflow-hidden @max-[520px]:col-span-full @max-[520px]:row-start-2">
                    <div className="h-full rounded-full bg-accent-solid" style={{ width: share * 100 + "%" }} />
                  </div>
                  <span className="text-right">{item[metric].toLocaleString()}</span>
                  <span className="text-right text-fg-muted">{(share * 100).toFixed(1)}%</span>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {requests.length > 0 && (
        <div className="mx-3 @min-[720px]:mx-[22px] flex gap-1">
          <Button size="sm" variant={history ? "ghost" : "secondary"} onClick={() => setRecent(false)}>Totals</Button>
          <Button size="sm" variant={history ? "secondary" : "ghost"} onClick={() => setRecent(true)}>
            Recent requests
          </Button>
        </div>
      )}
      <Collection key={String(history)} {...screen} rows={history ? requests : summary} />
    </>
  )
}
