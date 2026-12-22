/**
 * A slider for choosing a number or a range, with a value bubble above each thumb.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentProps, useCallback, useMemo } from "react"

import { Slider as SliderRoot, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider"

import { useHapticHandler } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"

const BUBBLE = [
  "pointer-events-none absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2 translate-y-1 scale-90 opacity-0",
  "rounded-[9px] bg-tooltip px-2 py-1 text-[13px] leading-4 font-semibold tabular-nums text-tooltip-fg whitespace-nowrap shadow-(--shadow-popover)",
  "motion-reduce:transition-opacity",
  "transition-[opacity,translate,scale] duration-200 ease-swift",
  "group-hover/thumb:translate-y-0 group-hover/thumb:scale-100 group-hover/thumb:opacity-100",
  "group-has-[:focus-visible]/thumb:translate-y-0 group-has-[:focus-visible]/thumb:scale-100 group-has-[:focus-visible]/thumb:opacity-100",
  "group-data-dragging/thumb:translate-y-0 group-data-dragging/thumb:scale-100 group-data-dragging/thumb:opacity-100"
].join(" ")

/**
 * Props for `Slider`. Pass an array as `value` or `defaultValue` for a range, with one thumb per entry.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type SliderProps = Omit<ComponentProps<typeof SliderRoot>, "className" | "children"> & {
  readonly className?: string
  /** How the bubble above each thumb writes its value. Screen readers announce the same text. */
  readonly formatValue?: (value: number) => string
  /** One accessible name per thumb. Defaults to "Value" for one thumb and "Start" and "End" for a range. */
  readonly thumbLabels?: ReadonlyArray<string>
}

const SINGLE_LABELS = ["Value"] as const
const RANGE_LABELS = ["Start", "End"] as const
const plain = (value: number) => String(value)

/**
 * The thumb grows while dragged and a bubble with the value rides above it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Slider({
  className,
  formatValue,
  thumbLabels,
  onValueCommit,
  value,
  defaultValue,
  ...props
}: SliderProps) {
  const initial = value ?? defaultValue ?? 0
  const count = Array.isArray(initial) ? initial.length : 1
  const labels = thumbLabels ?? (count === 1 ? SINGLE_LABELS : RANGE_LABELS)
  const thumbs = useMemo(() => Array.from({ length: count }, (_, index) => index), [count])
  const commit = useHapticHandler("selection", onValueCommit)
  const bubble = useCallback(
    (state: { readonly thumbValue: number }) => (
      <span aria-hidden="true" className={BUBBLE}>
        {(formatValue ?? plain)(state.thumbValue)}
      </span>
    ),
    [formatValue]
  )

  return (
    <SliderRoot
      {...(formatValue ? { format: formatValue } : {})}
      {...props}
      {...(value === undefined ? {} : { value })}
      {...(defaultValue === undefined ? {} : { defaultValue })}
      onValueCommit={commit}
      className={cn(
        "w-full touch-none select-none data-disabled:pointer-events-none data-disabled:opacity-45",
        className
      )}
    >
      <SliderControl className="flex h-8 items-center">
        <SliderTrack className="relative h-1.5 w-full rounded-full bg-field-2">
          <SliderIndicator className="absolute h-full rounded-full bg-accent-solid" />
          {thumbs.map((index) => (
            <SliderThumb
              key={index}
              index={index}
              aria-label={labels[index] ?? `Thumb ${String(index + 1)}`}
              className={cn(
                "group/thumb size-4 pointer-coarse:size-5 rounded-full bg-white shadow-(--shadow-knob)",
                "transition-[scale,box-shadow] duration-200 ease-swift hover:scale-110 data-dragging:scale-[1.25] motion-reduce:transition-none",
                "has-[:focus-visible]:shadow-[var(--shadow-knob),var(--shadow-focus)]"
              )}
            >
              {bubble}
            </SliderThumb>
          ))}
        </SliderTrack>
      </SliderControl>
    </SliderRoot>
  )
}
