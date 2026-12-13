/**
 * Log history.
 * @stability unstable
 * @since 0.0.1
 */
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
  if (!screen.rows.length) return <Collection {...screen} />

  return (
    <>
      <SignalChart rows={screen.rows} traces={false} range={range} select={setRange} />
      <Collection {...screen} range={range} clearRange={() => setRange(undefined)}>
        {(rows) => <SignalRows rows={rows} />}
      </Collection>
    </>
  )
}
