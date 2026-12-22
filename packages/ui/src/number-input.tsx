/**
 * A numeric field with decrement and increment buttons and an optional scrubbable unit.
 * @stability unstable
 * @since 0.0.1
 */
import {
  NumberInput as NumberInputRoot,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
  NumberInputScrubArea
} from "@ui-sdk/react/number-input"
import { type ComponentProps, useCallback, useId } from "react"

import { useHaptics } from "./haptics.tsx"
import { MinusIcon, PlusIcon } from "./icons.tsx"
import { fieldSurface } from "./input.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"

const STEP = [
  "grid shrink-0 place-items-center rounded-sm surface-control text-fg",
  "transition-[background-color,scale,opacity] duration-150 hover:bg-bg-2 focus-ring",
  "data-disabled:pointer-events-none data-disabled:opacity-35",
  // A disabled field already dims as a whole; its steppers must not fade a second time.
  "group-has-[input:disabled]/number:opacity-100!"
].join(" ")

// Each stepper fills the well's height less its 4px inset, so the corners nest at every size.
const STEP_SIZE = { sm: "size-5", md: "size-6 pointer-coarse:size-9", lg: "size-8 pointer-coarse:size-9" } as const

/**
 * Props for `NumberInput`. `size` is `md` by default.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
    readonly "aria-describedby"?: string
    readonly "aria-invalid"?: boolean | "true" | "false"
    readonly size?: keyof typeof STEP_SIZE
  }

/**
 * Steppers repeat while held, the wheel steps while focused, and the unit scrubs on drag. The unit also describes
 * the input, so "4" reads as "4, seats". Accessible-name and description props land on the input, not the wrapper.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NumberInput({
  className,
  id,
  placeholder,
  unit,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  size = "md",
  ...props
}: NumberInputProps) {
  const trigger = useHaptics()
  const labels = useUiLabels()
  const tick = useCallback(() => trigger("selection"), [trigger])
  const unitId = useId()
  const description = [describedBy, unit ? unitId : undefined].filter(Boolean).join(" ")

  return (
    <NumberInputRoot {...props} className={cn("w-full", className)}>
      <NumberInputGroup
        className={cn(
          fieldSurface({ size }),
          "group/number flex items-center gap-2 px-1 data-scrubbing:bg-bg dark:data-scrubbing:bg-field"
        )}
      >
        <NumberInputDecrement
          aria-label={labels.decrease ?? "Decrease"}
          className={cn(STEP, STEP_SIZE[size])}
          onClick={tick}
        >
          <MinusIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
        </NumberInputDecrement>
        <NumberInputControl
          {...(id === undefined ? {} : { id })}
          {...(placeholder === undefined ? {} : { placeholder })}
          {...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel })}
          {...(description ? { "aria-describedby": description } : {})}
          {...(invalid === undefined ? {} : { "aria-invalid": invalid })}
          className="h-full min-w-0 flex-1 bg-transparent text-center text-ellipsis text-[13px] pointer-coarse:text-base font-medium tabular-nums tracking-[-0.02em] outline-none placeholder:font-normal placeholder:text-fg-subtle"
        />
        {unit ?
          (
            <NumberInputScrubArea
              id={unitId}
              className="cursor-ew-resize rounded-sm px-1 text-[13px] font-medium text-fg-subtle select-none hover:text-fg-muted"
            >
              {unit}
            </NumberInputScrubArea>
          ) :
          null}
        <NumberInputIncrement
          aria-label={labels.increase ?? "Increase"}
          className={cn(STEP, STEP_SIZE[size])}
          onClick={tick}
        >
          <PlusIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInputRoot>
  )
}
