import { type ReactNode, useCallback, useState } from "react"

import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"

/** The states every product component designs for. */
export type DemoState = "ready" | "loading" | "empty" | "error"

const LABELS: Readonly<Record<DemoState, string>> = {
  ready: "Ready",
  loading: "Loading",
  empty: "Empty",
  error: "Error"
}

/** A demo's current state, and the switch that changes it in place. */
export function useDemoState(
  states: ReadonlyArray<DemoState> = ["ready", "loading", "empty", "error"]
): readonly [DemoState, ReactNode] {
  const [state, setState] = useState<DemoState>("ready")
  const change = useCallback((value: string | null) => setState((value ?? "ready") as DemoState), [])
  const control = (
    <SegmentedControl
      size="sm"
      value={state}
      onValueChange={change}
      aria-label="State"
    >
      {states.map((value) => <SegmentedControlItem key={value} value={value}>{LABELS[value]}</SegmentedControlItem>)}
    </SegmentedControl>
  )
  return [state, control] as const
}

/** Stands in for a retry in the error demos. */
export const retry = () => undefined

/** Marks a demo's data as made up, so nobody mistakes it for the app's. */
export function ExampleTag() {
  return (
    <span className="ms-auto inline-flex h-6 items-center rounded-full bg-pill px-2.5 text-[12px] font-medium text-fg-muted">
      Example data
    </span>
  )
}

/** A demo's controls row: the state switch on the left, the example tag on the right. */
export function DemoBar({ children }: { readonly children?: ReactNode }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      {children}
      <ExampleTag />
    </div>
  )
}
