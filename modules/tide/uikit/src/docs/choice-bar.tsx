import { useCallback } from "react"

import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"

/** A demo's switch between a few named choices, in the same look as the state switch. */
export function ChoiceBar<T extends string>({ label, options, value, onChange }: {
  readonly label: string
  readonly options: ReadonlyArray<readonly [T, string]>
  readonly value: T
  readonly onChange: (value: T) => void
}) {
  const change = useCallback((next: string | null) => {
    const picked = options.find(([option]) => option === next)
    if (picked !== undefined) onChange(picked[0])
  }, [onChange, options])
  return (
    <SegmentedControl size="sm" value={value} onValueChange={change} aria-label={label}>
      {options.map(([option, words]) => (
        <SegmentedControlItem key={option} value={option}>{words}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
