/**
 * Traces view.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { traceAtom, tracesAtom } from "../atoms/traces.ts"
import { ObservabilitySkeleton } from "../components/ObservabilitySkeleton.tsx"
import { SignalChart } from "../components/SignalChart.tsx"
import { SignalRows } from "../components/SignalRows.tsx"
import { Waterfall } from "../components/Waterfall.tsx"
import { traceList, traceSearchList } from "../model/listings.ts"
import { type Signals, visibleRows } from "../model/signal.ts"

/**
 * The trace search, or the waterfall of the trace in the URL. Search filters the waterfall; timing always uses the
 * full span set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TracesScreen() {
  const screen = useScreen()
  const { traceId } = useParams({ strict: false })
  const { view } = screen

  if (traceId) {
    return (
      <QueryState atom={traceAtom(traceId)(view.since)} name="trace" pending={<ObservabilitySkeleton />}>
        {(trace) => (
          <Collection listing={traceList} rows={trace.rows} spans>
            {(visible) => <Waterfall trace={trace} visible={visibleRows(trace.rows, visible)} />}
          </Collection>
        )}
      </QueryState>
    )
  }

  return (
    <QueryState atom={tracesAtom(view)} name="traces" pending={<ObservabilitySkeleton />}>
      {(traces) => <TraceList key={[view.since, view.app, view.mode].join("|")} traces={traces} />}
    </QueryState>
  )
}

// Keyed by the filter, so a selected histogram range never outlives the search it was chosen from.
function TraceList({ traces }: { traces: Signals }) {
  const [range, setRange] = useState<readonly [number, number]>()

  return (
    <>
      <SignalChart signals={traces} traces range={range} select={setRange} />
      <Collection listing={traceSearchList} rows={traces.rows} range={range} clearRange={() => setRange(undefined)}>
        {(rows) => <SignalRows kind="traces" rows={visibleRows(traces.rows, rows)} />}
      </Collection>
    </>
  )
}
