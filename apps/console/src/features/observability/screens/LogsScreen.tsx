/**
 * Log history.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { Collection } from "../../../components/Collection.tsx"
import Operations from "../../../components/Operations.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { SignalChart } from "../components/SignalChart.tsx"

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
      <Operations
        name={screen.name}
        rows={range
          ? screen.rows.filter((row) => Number(row.at) >= range[0] && Number(row.at) < range[1])
          : screen.rows}
        link={(key) => screen.href(screen.view.page, key)}
      />
    </>
  )
}
