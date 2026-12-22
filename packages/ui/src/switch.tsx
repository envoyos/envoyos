/**
 * On and off switch. Wraps the UI SDK switch.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { Switch as SwitchPrimitive, SwitchThumb } from "@ui-sdk/react/switch"
import { cva, type VariantProps } from "class-variance-authority"

import { useHapticHandler } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"

const track = cva(
  [
    "group/switch relative before:absolute before:inset-[-5px] inline-flex shrink-0 items-center rounded-full bg-switch p-0.5",
    // The track lays out left to right and mirrors in right-to-left text, so one translate moves the thumb both ways.
    "[direction:ltr] [&:dir(rtl)]:-scale-x-100",
    "transition-[background-color,opacity] duration-150 ease-out focus-ring",
    "hover:bg-[color-mix(in_srgb,var(--color-switch),var(--color-ink)_8%)] data-checked:bg-accent-solid data-checked:hover:bg-accent-solid-hover data-invalid:shadow-[inset_0_0_0_1.5px_var(--color-danger)]",
    "data-disabled:pointer-events-none data-disabled:not-in-[label]:opacity-45"
  ],
  {
    variants: {
      size: {
        sm: "h-3.5 w-[22px]",
        md: "h-5 w-[30px] p-[3px]",
        lg: "h-[26px] w-11"
      }
    },
    defaultVariants: { size: "md" }
  }
)

const thumb = cva(
  "block rounded-full bg-white shadow-(--shadow-knob) transition-transform duration-150 ease-swift",
  {
    variants: {
      size: {
        sm: "size-2.5 group-data-checked/switch:translate-x-2",
        md: "size-3.5 group-data-checked/switch:translate-x-2.5",
        lg: "size-[22px] group-data-checked/switch:translate-x-[18px]"
      }
    },
    defaultVariants: { size: "md" }
  }
)

/**
 * Props for `Switch`. `size` defaults to `md`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SwitchProps =
  & Omit<ComponentProps<typeof SwitchPrimitive>, "className" | "children">
  & VariantProps<typeof track>
  & { readonly className?: string }

/**
 * A toggle track with a sliding thumb. Changing it plays a selection haptic before `onCheckedChange`. It mirrors
 * in right-to-left text.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Switch({ className, size, onCheckedChange, ...props }: SwitchProps) {
  const change = useHapticHandler("selection", onCheckedChange)
  return (
    <SwitchPrimitive {...props} onCheckedChange={change} className={cn(track({ size }), className)}>
      <SwitchThumb className={thumb({ size })} />
    </SwitchPrimitive>
  )
}
