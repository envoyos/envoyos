/**
 * Traces view.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { SignalChart } from "../components/SignalChart.tsx"
import { SignalRows } from "../components/SignalRows.tsx"
import { Waterfall } from "../components/Waterfall.tsx"

/**
 * Use the sample distribution for search and the full span set for timing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TracesScreen() {
  const screen = useScreen()
  const [range, setRange] = useState<readonly [number, number]>()
  if (screen.view.id) {
    return <Collection {...screen}>{(visible) => <Waterfall rows={screen.rows} visible={visible} />}</Collection>
  }

  return (
    <>
      <SignalChart rows={screen.rows} traces range={range} select={setRange} />
      <Collection {...screen} range={range} clearRange={() => setRange(undefined)}>
        {(rows) => <SignalRows rows={rows} />}
      </Collection>
    </>
  )
}
