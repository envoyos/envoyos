import { type ComponentProps, useCallback } from "react"

import {
  Toggle as TogglePrimitive,
  ToggleGroup as ToggleGroupPrimitive,
  ToggleIcon as ToggleIconPrimitive
} from "@ui-sdk/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"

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
         * The icon is the state: outlined when off, filled in the tone when on, the way X's like works.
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

export type ToggleProps =
  & Omit<ComponentProps<typeof TogglePrimitive>, "className">
  & VariantProps<typeof toggleVariants>
  & { readonly className?: string }

export function Toggle({ className, variant, size, tone, onPressedChange, ...props }: ToggleProps) {
  const trigger = useHaptics()
  const change = useCallback<NonNullable<ToggleProps["onPressedChange"]>>(
    (pressed, details) => {
      trigger("selection")
      onPressedChange?.(pressed, details)
    },
    [onPressedChange, trigger]
  )
  return (
    <TogglePrimitive
      {...props}
      onPressedChange={change}
      className={cn(toggleVariants({ variant, size, tone }), className)}
    />
  )
}

export function ToggleIcon({
  className,
  ...props
}: Omit<ComponentProps<typeof ToggleIconPrimitive>, "className"> & {
  readonly className?: string
}) {
  return <ToggleIconPrimitive {...props} className={cn("inline-grid place-items-center", className)} />
}

export type ToggleGroupProps = Omit<ComponentProps<typeof ToggleGroupPrimitive>, "className"> & {
  readonly className?: string
}

/** A row of toggles in one well. Arrow keys move between them. */
export function ToggleGroup({ className, onValueChange, ...props }: ToggleGroupProps) {
  const trigger = useHaptics()
  const change = useCallback<NonNullable<ToggleGroupProps["onValueChange"]>>(
    (value, details) => {
      trigger("selection")
      onValueChange?.(value, details)
    },
    [onValueChange, trigger]
  )
  return (
    <ToggleGroupPrimitive
      {...props}
      onValueChange={change}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg bg-action p-1 shadow-hairline data-[orientation=vertical]:flex-col",
        className
      )}
    />
  )
}
