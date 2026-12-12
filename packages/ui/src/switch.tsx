import { type ComponentProps, useCallback } from "react"

import { Switch as SwitchPrimitive, SwitchThumb } from "@ui-sdk/react/switch"
import { cva, type VariantProps } from "class-variance-authority"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"

const track = cva(
  [
    "group/switch relative inline-flex shrink-0 items-center rounded-full bg-switch p-0.5",
    "transition-[background-color,opacity] duration-150 ease-out focus-ring",
    "hover:bg-[color-mix(in_srgb,var(--color-switch),var(--color-ink)_8%)] data-checked:bg-accent-solid data-checked:hover:bg-accent-solid-hover data-invalid:shadow-[inset_0_0_0_1.5px_var(--color-danger)]",
    "data-disabled:pointer-events-none data-disabled:not-in-[label]:opacity-45"
  ],
  {
    variants: {
      size: {
        sm: "h-4 w-7",
        md: "h-5 w-[30px] p-[3px]",
        lg: "h-[26px] w-11"
      }
    },
    defaultVariants: { size: "md" }
  }
)

/**
 * Pressing stretches the knob toward the travel direction, then it springs across. Widths are in px so
 * the travel lands exactly on the far edge.
 */
const thumb = cva(
  "block rounded-full bg-white shadow-(--shadow-knob) transition-[translate,width] duration-150 ease-out will-change-transform",
  {
    variants: {
      size: {
        sm:
          "size-3 group-active/switch:w-3.5 group-data-checked/switch:translate-x-3 group-data-checked/switch:group-active/switch:translate-x-2.5",
        md:
          "size-3.5 group-active/switch:w-4 group-data-checked/switch:translate-x-2.5 group-data-checked/switch:group-active/switch:translate-x-2",
        lg:
          "size-[22px] group-active/switch:w-[27px] group-data-checked/switch:translate-x-[18px] group-data-checked/switch:group-active/switch:translate-x-[13px]"
      }
    },
    defaultVariants: { size: "md" }
  }
)

export type SwitchProps =
  & Omit<ComponentProps<typeof SwitchPrimitive>, "className" | "children">
  & VariantProps<typeof track>
  & { readonly className?: string }

export function Switch({ className, size, onCheckedChange, ...props }: SwitchProps) {
  const trigger = useHaptics()
  const change = useCallback<NonNullable<SwitchProps["onCheckedChange"]>>(
    (checked, details) => {
      trigger("selection")
      onCheckedChange?.(checked, details)
    },
    [onCheckedChange, trigger]
  )
  return (
    <SwitchPrimitive {...props} onCheckedChange={change} className={cn(track({ size }), className)}>
      <SwitchThumb className={thumb({ size })} />
    </SwitchPrimitive>
  )
}
