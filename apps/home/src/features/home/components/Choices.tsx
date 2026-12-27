/**
 * A short set of options shown side by side, where picking one applies it at once.
 * @stability unstable
 * @since 0.0.1
 */
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

/** @internal */
export function Choices<Value extends string>({ name, options, value, change, block = false }: {
  readonly name: string
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string }>
  readonly value: string
  readonly change: (value: Value) => void
  readonly block?: boolean
}) {
  return (
    <SegmentedControl
      size={block ? "md" : "sm"}
      block={block}
      className="max-w-full"
      aria-label={name}
      value={value}
      onValueChange={(next) => {
        const option = options.find((entry) => entry.value === next)
        if (option) change(option.value)
      }}
    >
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>{option.label}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
