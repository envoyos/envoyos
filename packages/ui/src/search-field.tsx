/**
 * A search field with a clear button, and the clear button on its own for any input group. Kept apart from
 * `input.tsx` so a page with plain inputs does not load the kit's labels.
 * @stability unstable
 * @since 0.0.1
 */
import { InputClear as InputClearPrimitive } from "@ui-sdk/react/input"
import type { ComponentProps, ReactNode } from "react"

import { SearchIcon, XIcon } from "./icons.tsx"
import { InputGroup, InputGroupInput, InputIcon } from "./input.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * A round button that clears the input. Its label defaults to "Clear".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InputClear({
  className,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof InputClearPrimitive>, "children">>) {
  const labels = useUiLabels()

  return (
    <InputClearPrimitive
      aria-label={labels.clear ?? "Clear"}
      {...props}
      className={cn(
        "relative grid size-6 shrink-0 place-items-center rounded-full bg-field-2 text-icon-strong transition-[background-color,color,scale] duration-150 hover:bg-[color-mix(in_srgb,var(--color-field-2),var(--color-ink)_8%)] hover:text-fg focus-ring",
        "pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5",
        "animate-pop-in motion-reduce:animate-none",
        className
      )}
    >
      <XIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
    </InputClearPrimitive>
  )
}

/**
 * Keep the clear affordance and leading icon inside the field's focus ring.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchField({ className, leading, trailing, ...props }: ComponentProps<typeof InputGroupInput> & {
  readonly leading?: ReactNode
  readonly trailing?: ReactNode
}) {
  const labels = useUiLabels()

  return (
    <InputGroup className={cn("gap-1", className)}>
      <InputIcon className="ps-0 [&_svg]:size-4">{leading ?? <SearchIcon />}</InputIcon>
      <InputGroupInput {...props} type="search" className="[&::-webkit-search-cancel-button]:hidden" />
      {/* The clear button shows only while the field is filled, controlled or not. */}
      <InputClear aria-label={labels.clearSearch ?? "Clear search"} className="size-5" />
      {trailing}
    </InputGroup>
  )
}
