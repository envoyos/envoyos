/**
 * Toggle button that holds a pressed state. Wraps the UI SDK toggle.
 * @stability unstable
 * @since 0.0.1
 */
import { Toggle as TogglePrimitive, ToggleIcon as ToggleIconPrimitive } from "@ui-sdk/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Class names for `Toggle`. `variant` defaults to `ghost`, `size` to `md` and `tone` to `accent`. `tone` colors
 * the icon of a `fill` toggle only.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const toggleVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap text-fg-muted select-none",
    "transition-[background-color,color,box-shadow,scale] duration-150 ease-out focus-ring press",
    "hover:bg-hover hover:text-fg active:bg-pressed data-pressed:text-ink",
    "pointer-coarse:min-h-9 pointer-coarse:min-w-9 data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:shrink-0"
  ],
  {
    variants: {
      variant: {
        ghost: "data-pressed:bg-pressed",
        outline:
          "bg-action shadow-hairline hover:bg-control-hover data-pressed:bg-accent-50 data-pressed:text-accent-700 data-pressed:shadow-[inset_0_0_0_1px_var(--color-accent-200)]",
        solid: "data-pressed:bg-ink data-pressed:text-on-ink data-pressed:hover:bg-ink-hover",
        /*
         * The icon is the state: outlined when off, filled in the tone when on, like a favourite.
         * The icon sinks while held and springs back with an overshoot only when the press turns it on,
         * a transition rather than a keyframe so a toggle that mounts pressed doesn't pop.
         */
        fill: [
          "hover:bg-[color-mix(in_oklab,var(--toggle-tone)_10%,transparent)] hover:[&_svg]:text-(color:--toggle-tone)",
          "active:bg-[color-mix(in_oklab,var(--toggle-tone)_16%,transparent)]",
          "data-pressed:[&_svg]:fill-current data-pressed:[&_svg]:text-(color:--toggle-tone)",
          "[&_svg]:transition-[scale,color] [&_svg]:duration-150 [&_svg]:ease-out active:[&_svg]:opacity-80",
          "data-pressed:not-active:[&_svg]:duration-150 data-pressed:not-active:[&_svg]:ease-swift",
          "motion-reduce:[&_svg]:transition-none motion-reduce:active:[&_svg]:scale-100"
        ]
      },
      /** The colour a `fill` toggle's icon takes. */
      tone: {
        accent: "[--toggle-tone:var(--color-accent)]",
        danger: "[--toggle-tone:var(--color-danger)]",
        warning: "[--toggle-tone:var(--color-warning)]"
      },
      size: {
        sm: "h-(--control-sm) min-w-(--control-sm) rounded-xs px-1.5 text-xs [&_svg]:size-3.5",
        md:
          "h-(--control-md) min-w-(--control-md) pointer-coarse:h-(--control-touch) rounded-sm px-2 text-[13px] [&_svg]:size-4",
        lg:
          "h-(--control-lg) min-w-(--control-lg) pointer-coarse:h-(--control-touch) rounded-sm px-2.5 text-[13px] [&_svg]:size-4"
      }
    },
    defaultVariants: { variant: "ghost", size: "md", tone: "accent" }
  }
)

/**
 * Props for `Toggle`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ToggleProps =
  & Omit<ComponentProps<typeof TogglePrimitive>, "className">
  & VariantProps<typeof toggleVariants>
  & { readonly className?: string }

/**
 * A button that stays pressed until pressed again. Changing it plays a selection haptic before `onPressedChange`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Toggle({ className, variant, size, tone, onPressedChange, ...props }: ToggleProps) {
  const change = useHapticHandler("selection", onPressedChange)

  return (
    <TogglePrimitive
      {...props}
      onPressedChange={change}
      className={cn(toggleVariants({ variant, size, tone }), className)}
    />
  )
}

/**
 * Wrapper for the icon inside a `Toggle`, for swapping icons by pressed state.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToggleIcon({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToggleIconPrimitive>>) {
  return <ToggleIconPrimitive {...props} className={cn("inline-grid place-items-center", className)} />
}
