/**
 * The text field and its building blocks: the shared field surface, input groups with addons, a clear button and a search field.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  Input as InputPrimitive,
  InputClear as InputClearPrimitive,
  InputGroup as InputGroupPrimitive
} from "@ui-sdk/react/input"
import { cva, type VariantProps } from "class-variance-authority"
import { SearchIcon, XIcon } from "./icons.tsx"

import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * A text field uses a soft grey well that turns white with a focus ring (in dark it keeps its fill,
 * since the page colour would read as a hole). The ring follows the text control's
 * `:focus-visible`, so a focused clear or reveal button inside a group keeps its own ring instead.
 * `aria-invalid` on the control, or on a control inside the group, tints it red.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const fieldSurface = cva(
  [
    "field-surface w-full min-w-0 bg-panel shadow-hairline text-fg outline-none",
    "transition-[background-color,box-shadow,opacity] duration-150 ease-out",
    "hover:bg-[color-mix(in_srgb,var(--color-field),var(--color-ink)_3%)]",
    "focus-visible:bg-bg has-[:is(input,textarea):focus-visible]:bg-bg",
    "dark:focus-visible:bg-field dark:has-[:is(input,textarea):focus-visible]:bg-field",
    "focus-visible:shadow-[inset_0_0_0_1px_var(--color-hairline),var(--shadow-focus)]",
    "has-[:is(input,textarea):focus-visible]:shadow-[inset_0_0_0_1px_var(--color-hairline),var(--shadow-focus)]",
    "aria-invalid:bg-danger-tint/70 has-[[aria-invalid=true]]:bg-danger-tint/70",
    "aria-invalid:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
    "has-[[aria-invalid=true]]:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
    "aria-invalid:focus-visible:bg-danger-tint/70 has-[[aria-invalid=true]:focus-visible]:bg-danger-tint/70",
    "aria-invalid:focus-visible:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]",
    "has-[[aria-invalid=true]:focus-visible]:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]",
    // Only a disabled text control dims the well: a stepper disabled at its limit must not.
    "disabled:cursor-not-allowed disabled:opacity-50",
    "has-[:is(input,textarea):disabled]:cursor-not-allowed has-[:is(input,textarea):disabled]:opacity-50",
    // Read-only drops the fill for an outline, so a fixed value never passes for an editable one.
    "data-readonly:bg-transparent data-readonly:shadow-[inset_0_0_0_1px_var(--color-border-strong)] data-readonly:hover:bg-transparent"
  ],
  {
    variants: {
      size: {
        sm: "h-(--control-sm) rounded-sm text-xs",
        md: "h-(--control-md) rounded-md text-[13px] pointer-coarse:h-(--control-touch) pointer-coarse:text-base",
        lg: "h-(--control-lg) pointer-coarse:h-(--control-touch) rounded-lg text-base"
      }
    },
    defaultVariants: { size: "md" }
  }
)

const PADDING = { sm: "px-3", md: "px-3", lg: "px-[18px]" } as const

type Size = NonNullable<VariantProps<typeof fieldSurface>["size"]>

/**
 * Props for `Input`. Every primitive prop passes through except `className` and `size`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type InputProps = Omit<ComponentProps<typeof InputPrimitive>, "className" | "size"> & {
  readonly className?: string
  readonly size?: Size
}

/**
 * A single-line text field in the shared field surface. `size` is `md` by default.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Input({ className, size = "md", ...props }: InputProps) {
  return (
    <InputPrimitive
      {...props}
      className={cn(
        fieldSurface({ size }),
        PADDING[size],
        "tracking-[-0.011em] placeholder:text-fg-subtle",
        className
      )}
    />
  )
}

/**
 * Props for `InputGroup`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type InputGroupProps = ClassNameProp<ComponentProps<typeof InputGroupPrimitive>> & {
  readonly size?: Size
}

/**
 * Text, icons or buttons beside an input. Put a bare `InputGroupInput` inside.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function InputGroup({ className, size = "md", ...props }: InputGroupProps) {
  return (
    <InputGroupPrimitive
      {...props}
      data-size={size}
      className={cn(
        fieldSurface({ size }),
        "group/input flex items-center gap-2 overflow-hidden",
        size === "sm" ? "px-2.5" : "px-3",
        className
      )}
    />
  )
}

/**
 * The bare input inside an `InputGroup`. It fills the space the addons leave.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function InputGroupInput({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof InputPrimitive>>) {
  return (
    <InputPrimitive
      {...props}
      className={cn(
        "h-full min-w-0 flex-1 bg-transparent px-1 tracking-[-0.011em] outline-none placeholder:text-fg-subtle disabled:cursor-not-allowed",
        className
      )}
    />
  )
}

/**
 * Quiet text beside the value, like the `@` before a handle.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function InputAddon({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      {...props}
      className={cn(
        // Pulled toward a neighbouring input so `https://` and `example.com` read as one value.
        "shrink-0 whitespace-nowrap text-fg-subtle select-none first:ps-1 last:pe-1 [&:has(+input)]:-me-1.5 [input+&]:-ms-1.5",
        className
      )}
    />
  )
}

/**
 * A leading icon for an `InputGroup`. It is hidden from screen readers and darkens when the group has focus.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function InputIcon({
  className,
  children
}: {
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center ps-1 text-icon transition-colors group-focus-within/input:text-icon-strong [&_svg]:size-[18px]",
        className
      )}
    >
      {children}
    </span>
  )
}

/**
 * A round button that clears the input. Its label defaults to "Clear".
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function InputClear({
  className,
  ...props
}: Omit<ComponentProps<typeof InputClearPrimitive>, "className" | "children"> & {
  readonly className?: string
}) {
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
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SearchField({ className, leading, trailing, ...props }: ComponentProps<typeof InputGroupInput> & {
  leading?: ReactNode
  trailing?: ReactNode
}) {
  const labels = useUiLabels()

  return (
    <InputGroup className={cn("gap-1", className)}>
      <InputIcon className="ps-0 [&_svg]:size-4">{leading ?? <SearchIcon />}</InputIcon>
      <InputGroupInput {...props} type="search" className="[&::-webkit-search-cancel-button]:hidden" />
      {props.value ? <InputClear aria-label={labels.clearSearch ?? "Clear search"} className="size-5" /> : trailing}
    </InputGroup>
  )
}
