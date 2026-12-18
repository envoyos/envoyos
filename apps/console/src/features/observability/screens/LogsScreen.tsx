/**
 * Log history.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { SignalChart } from "../components/SignalChart.tsx"
import { SignalRows } from "../components/SignalRows.tsx"

/**
 * Keep the selected histogram range scoped to this log stream.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function LogsScreen() {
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
      {!!screen.rows.length && <SignalChart rows={screen.rows} traces={false} range={range} select={setRange} />}
      <Collection
        {...screen}
        range={range}
        clearRange={() => setRange(undefined)}
        search={{ value: url.searchParams.get("q") ?? "", change: (term) => update("q", term) }}
        toolbar={
          <>
            {view.trace && (
              <Button size="sm" variant="secondary" title={view.trace} onClick={() => update("trace", "")}>
                Trace {view.trace.slice(0, 8)} ×
              </Button>
            )}
            <ViewMenu
              label="Minimum severity"
              value={view.level ?? "All levels"}
              options={["All levels", "info", "warning", "error"]}
              change={(value) => update("level", value === "All levels" ? "all" : value)}
            />
          </>
        }
      >
        {(rows) => <SignalRows rows={rows} />}
      </Collection>
    </>
  )
}
