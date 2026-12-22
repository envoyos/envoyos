/**
 * The browser's native select in the field style, with its option and group parts.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { useFieldControl } from "@ui-sdk/react/field"
import { ChevronDownIcon } from "./icons.tsx"

import { fieldSurface } from "./input.tsx"
import { cn } from "./lib/cn.ts"

const PADDING = {
  sm: "ps-3 pe-9",
  md: "ps-4 pe-11",
  lg: "ps-[18px] pe-12"
} as const

const CHEVRON = {
  sm: "end-3 size-4",
  md: "end-4 size-[18px]",
  lg: "end-[18px] size-5"
} as const

/**
 * Props for `NativeSelect`. `size` is `sm`, `md` or `lg` and defaults to `md`. `multiple` is not supported. Every
 * other prop passes through to the `select`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type NativeSelectProps = Omit<ComponentProps<"select">, "size" | "multiple"> & {
  readonly size?: keyof typeof PADDING
}

/**
 * The browser's own `<select>` in the field style: the phone's native picker, no JavaScript list,
 * and it submits with a form like any input. Inside a `Field` it takes the field's label,
 * description, error and disabled state. Use `Select` when options need icons or search.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NativeSelect({ size = "md", className, ...props }: NativeSelectProps) {
  const field = useFieldControl()
  const own = {
    ...props,
    name: props.name ?? field?.name,
    disabled: props.disabled ?? field?.disabled
  }
  const control = field ? field.props(own) : own
  return (
    <span
      data-slot="native-select"
      className={cn("group/native-select relative flex w-full min-w-0 has-disabled:cursor-not-allowed", className)}
    >
      <select
        {...control}
        className={cn(
          fieldSurface({ size }),
          PADDING[size],
          "cursor-pointer appearance-none truncate tracking-[-0.011em] disabled:cursor-not-allowed",
          // An empty first option reads as a placeholder until something is chosen.
          "has-[option[value='']:checked]:text-fg-subtle [&>option]:text-fg [&>option]:bg-popover"
        )}
      />
      <ChevronDownIcon
        aria-hidden="true"
        strokeWidth={2.25}
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-icon transition-colors group-hover/native-select:text-icon-strong group-has-disabled/native-select:opacity-50",
          CHEVRON[size]
        )}
      />
    </span>
  )
}

/**
 * Props for `NativeSelectOption`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type NativeSelectOptionProps = ComponentProps<"option">

/**
 * An option in a `NativeSelect`. It is a plain `option`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NativeSelectOption(props: NativeSelectOptionProps) {
  return <option {...props} />
}

/**
 * Props for `NativeSelectGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type NativeSelectGroupProps = ComponentProps<"optgroup">

/**
 * A labeled group of options in a `NativeSelect`. It is a plain `optgroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NativeSelectGroup(props: NativeSelectGroupProps) {
  return <optgroup {...props} />
}
