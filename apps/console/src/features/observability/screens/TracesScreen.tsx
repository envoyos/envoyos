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
import { TraceHeader } from "../components/TraceHeader.tsx"
import { Waterfall } from "../components/Waterfall.tsx"
import { WaterfallControls } from "../components/WaterfallControls.tsx"
import { useWaterfallView } from "../hooks/useWaterfallView.ts"
import { stepList, traceSearchList } from "../model/listings.ts"
import { type Signals, visibleRows } from "../model/signal.ts"

/**
 * The trace search, or the trace in the URL: what it was, then its steps. Search filters the steps. Timing always
 * uses all of them.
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
        {(trace) => <Trace key={traceId} trace={trace} />}
      </QueryState>
    )
  }

  return (
    <QueryState atom={tracesAtom(view)} name="traces" pending={<ObservabilitySkeleton />}>
      {(traces) => <TraceList key={[view.since, view.app, view.mode].join("|")} traces={traces} />}
    </QueryState>
  )
}

function Trace({ trace }: { trace: Signals }) {
  const view = useWaterfallView()

  return (
    <>
      <TraceHeader rows={trace.rows} />
      <Collection
        listing={stepList}
        rows={trace.rows}
        toolbar={trace.rows.length > 0 && <WaterfallControls rows={trace.rows} view={view} />}
        spans
      >
        {(visible) => <Waterfall trace={trace} visible={visibleRows(trace.rows, visible)} view={view} />}
      </Collection>
    </>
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
