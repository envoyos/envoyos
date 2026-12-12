/**
 * Table view.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { useScreen } from "../../shell/screens/Screen.tsx"
import { Collection } from "../components/Collection.tsx"
import Operations from "../components/Operations.tsx"
import { SignalChart } from "../components/SignalChart.tsx"

/**
 * Use a virtual table for long catalogs and streams.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableScreen({ logs = false }: { logs?: boolean }) {
  const screen = useScreen()
  const [range, setRange] = useState<readonly [number, number]>()
  if (!screen.rows.length) return <Collection {...screen} />

  return (
    <>
      {logs && <SignalChart rows={screen.rows} traces={false} range={range} select={setRange} />}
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
