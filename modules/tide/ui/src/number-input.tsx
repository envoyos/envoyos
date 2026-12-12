import { type ComponentProps, useCallback } from "react"

import {
  NumberInput as NumberInputRoot,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
  NumberInputScrubArea
} from "@ui-sdk/react/number-input"
import { MinusIcon, PlusIcon } from "lucide-react"

import { useHaptics } from "./haptics.tsx"
import { fieldSurface } from "./input.tsx"
import { cn } from "./lib/cn.ts"

// Radius is the well's 12px minus the 6px inset. White keys on the grey well in light; in dark they go flat one step above the well (Aave).
const STEP = [
  "grid size-9 shrink-0 place-items-center rounded-xs bg-bg text-fg shadow-hairline",
  "transition-[background-color,scale,opacity] duration-150 hover:bg-bg-2 active:scale-90 focus-ring",
  "dark:bg-field-2 dark:shadow-none dark:hover:bg-[color-mix(in_srgb,var(--color-field-2),var(--color-ink)_8%)]",
  "data-disabled:pointer-events-none data-disabled:opacity-35",
  // A disabled field already dims as a whole; its steppers must not fade a second time.
  "group-has-[input:disabled]/number:opacity-100!"
].join(" ")

export type NumberInputProps =
  & Omit<
    ComponentProps<typeof NumberInputRoot>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly id?: string
    readonly placeholder?: string
    /** Text after the number, like a currency. Dragging it scrubs the value. */
    readonly unit?: string
    readonly "aria-label"?: string
  }

/** Steppers repeat while held, the wheel steps while focused, and the unit scrubs on drag. */
export function NumberInput({
  className,
  id,
  placeholder,
  unit,
  "aria-label": ariaLabel,
  ...props
}: NumberInputProps) {
  const trigger = useHaptics()
  const tick = useCallback(() => trigger("selection"), [trigger])
  return (
    <NumberInputRoot {...props} className={cn("w-full", className)}>
      <NumberInputGroup
        className={cn(
          fieldSurface(),
          "group/number flex items-center gap-2 px-1.5 data-scrubbing:bg-bg dark:data-scrubbing:bg-field"
        )}
      >
        <NumberInputDecrement aria-label="Decrease" className={STEP} onClick={tick}>
          <MinusIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
        </NumberInputDecrement>
        <NumberInputControl
          {...(id === undefined ? {} : { id })}
          {...(placeholder === undefined ? {} : { placeholder })}
          {...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel })}
          className="h-full min-w-0 flex-1 bg-transparent text-center text-ellipsis text-[17px] font-semibold tabular-nums tracking-[-0.02em] outline-none placeholder:font-normal placeholder:text-fg-subtle"
        />
        {unit ?
          (
            <NumberInputScrubArea className="cursor-ew-resize rounded-sm px-1 text-[15px] font-medium text-fg-subtle select-none hover:text-fg-muted">
              {unit}
            </NumberInputScrubArea>
          ) :
          null}
        <NumberInputIncrement aria-label="Increase" className={STEP} onClick={tick}>
          <PlusIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInputRoot>
  )
}
