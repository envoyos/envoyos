/**
 * A group of toggles that share one value, in a well or joined into one bar.
 * @stability unstable
 * @since 0.0.1
 */
import { Toggle as TogglePrimitive, ToggleGroup as ToggleGroupPrimitive } from "@ui-sdk/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"
import { type ComponentProps, createContext, use, useMemo } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { toggleVariants } from "./toggle.tsx"

type Look = VariantProps<typeof toggleVariants>
type Variant = NonNullable<Look["variant"]>
type Size = NonNullable<Look["size"]>
type Tone = NonNullable<Look["tone"]>

const GroupContext = createContext<{ readonly variant: Variant; readonly size: Size; readonly tone: Tone }>({
  variant: "ghost",
  size: "md",
  tone: "accent"
})

const group = cva(
  "inline-flex w-fit items-center data-disabled:opacity-60 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
  {
    variants: {
      variant: {
        // Ghost, solid and fill toggles sit in one well; outline toggles join into a single bar.
        ghost: "gap-1 bg-bg p-1 shadow-hairline",
        solid: "gap-1 bg-bg p-1 shadow-hairline",
        fill: "gap-1 bg-bg p-1 shadow-hairline",
        outline: "bg-bg shadow-hairline"
      },
      size: {
        // The well's radius is the item's plus its 4px inset, so the corners stay concentric.
        sm: "rounded-md",
        md: "rounded-lg",
        lg: "rounded-lg"
      }
    },
    compoundVariants: [
      { variant: "outline", size: "sm", className: "rounded-xs" },
      { variant: "outline", size: "md", className: "rounded-sm" },
      { variant: "outline", size: "lg", className: "rounded-sm" }
    ],
    defaultVariants: { variant: "ghost", size: "md" }
  }
)

// Joined toggles: square inner corners, a hairline between neighbours, and an inset focus ring so
// the ring isn't hidden under the next toggle.
const joined = [
  "relative rounded-none shadow-none first:rounded-s-[inherit] last:rounded-e-[inherit]",
  "in-data-[orientation=vertical]:first:rounded-t-[inherit] in-data-[orientation=vertical]:first:rounded-b-none in-data-[orientation=vertical]:last:rounded-b-[inherit] in-data-[orientation=vertical]:last:rounded-t-none",
  // Every item's divider is absolute, so none of them ever takes a flex slot (a static `::before`
  // would add a gap's width to the item when a state rule creates it).
  "before:pointer-events-none before:absolute before:inset-y-2 before:start-0 before:w-px before:bg-border before:transition-opacity first:before:opacity-0",
  "in-data-[orientation=vertical]:before:inset-x-2 in-data-[orientation=vertical]:before:inset-y-auto in-data-[orientation=vertical]:before:top-0 in-data-[orientation=vertical]:before:h-px in-data-[orientation=vertical]:before:w-auto",
  "focus-visible:z-10 focus-visible:shadow-[inset_0_0_0_1px_var(--color-focus)]",
  "data-pressed:z-[1] data-pressed:shadow-[inset_0_0_0_1px_var(--color-accent-200)] data-pressed:before:opacity-0 data-pressed:[&+*]:before:opacity-0",
  // The pressed ring would hide the focus ring, so a focused pressed toggle takes the focus ring.
  "data-pressed:focus-visible:z-10 data-pressed:focus-visible:shadow-[inset_0_0_0_1px_var(--color-focus)]"
].join(" ")

/**
 * Props for `ToggleGroup`. `variant`, `size` and `tone` default to `ghost`, `md` and `accent`. Changing the value
 * fires a selection haptic.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ToggleGroupProps = ClassNameProp<ComponentProps<typeof ToggleGroupPrimitive>> & {
  readonly variant?: Variant
  readonly size?: Size
  /** The colour a `fill` item's icon takes; an item can set its own. */
  readonly tone?: Tone
}

/**
 * Toggles that share one value: one pressed at a time, or several with `multiple`. One tab stop,
 * arrow keys between them. Variant, size and tone reach every `ToggleGroupItem` inside.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToggleGroup({
  variant = "ghost",
  size = "md",
  tone = "accent",
  className,
  onValueChange,
  ...props
}: ToggleGroupProps) {
  const change = useHapticHandler("selection", onValueChange)
  const look = useMemo(() => ({ variant, size, tone }), [size, tone, variant])

  return (
    <GroupContext value={look}>
      <ToggleGroupPrimitive
        {...props}
        onValueChange={change}
        data-variant={variant}
        className={cn(group({ variant, size }), className)}
      />
    </GroupContext>
  )
}

/**
 * Props for `ToggleGroupItem`. `value` is required. `tone` overrides the group's tone for this item.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ToggleGroupItemProps =
  & Omit<ComponentProps<typeof TogglePrimitive>, "className" | "value">
  & {
    readonly value: string
    readonly className?: string
    readonly tone?: Tone
  }

/**
 * One toggle in the group. An icon-only item needs an `aria-label`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToggleGroupItem({ className, tone, ...props }: ToggleGroupItemProps) {
  const look = use(GroupContext)

  return (
    <TogglePrimitive
      {...props}
      className={cn(
        toggleVariants({ variant: look.variant, size: look.size, tone: tone ?? look.tone }),
        look.variant === "outline" && joined,
        className
      )}
    />
  )
}
