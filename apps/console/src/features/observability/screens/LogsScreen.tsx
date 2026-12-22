/**
 * Log history.
 * @stability unstable
 * @since 0.0.1
 */
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import { XIcon } from "@envoyos/ui/icons"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { logsAtom } from "../atoms/logs.ts"
import { ObservabilitySkeleton } from "../components/ObservabilitySkeleton.tsx"
import { SignalChart } from "../components/SignalChart.tsx"
import { SignalRows } from "../components/SignalRows.tsx"
import { logList } from "../model/listings.ts"
import { type Signals, visibleRows } from "../model/signal.ts"

const levels = [
  { value: "all", label: "All levels" },
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "error", label: "Error" }
]

/**
 * The logs of the window, filtered by app, level and trace from the URL.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LogsScreen() {
  const { view } = useScreen()

  return (
    <QueryState atom={logsAtom(view)} name="logs" pending={<ObservabilitySkeleton />}>
      {(logs) => <LogList key={[view.since, view.app, view.level, view.trace].join("|")} logs={logs} />}
    </QueryState>
  )
}

// Keyed by the filter, so a selected histogram range never outlives the stream it was chosen from.
function LogList({ logs }: { logs: Signals }) {
  const screen = useScreen()
  const [range, setRange] = useState<readonly [number, number]>()
  const router = useRouter()
  const current = useRouterState({ select: (state) => state.location.href })
  const url = new URL(current, location.origin)
  const { view } = screen

  function update(key: string, value: string) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    url.searchParams.delete("id")
    const next = url.pathname + url.search

    if (key === "q") router.history.replace(next)
    else router.history.push(next)
  }

  return (
    <>
      {!!logs.rows.length && <SignalChart signals={logs} traces={false} range={range} select={setRange} />}
      <Collection
        listing={logList}
        rows={logs.rows}
        range={range}
        clearRange={() => setRange(undefined)}
        search={{ value: url.searchParams.get("q") ?? "", change: (term) => update("q", term) }}
        toolbar={
          <>
            {view.trace && (
              <span className="inline-flex items-center gap-1 text-xs text-fg-muted" title={view.trace}>
                Trace {view.trace.slice(0, 8)}
                <IconButton aria-label="Remove trace filter" onClick={() => update("trace", "")}>
                  <XIcon size={14} />
                </IconButton>
              </span>
            )}
            <ViewMenu
              label="Minimum severity"
              value={view.level ?? "all"}
              options={levels}
              onValueChange={(value) => update("level", value)}
            />
          </>
        }
      >
        {(rows) => <SignalRows kind="logs" rows={visibleRows(logs.rows, rows)} />}
      </Collection>
    </>
  )
}
