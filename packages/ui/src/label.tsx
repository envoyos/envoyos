import type { ComponentProps } from "react"

import { Label as LabelPrimitive } from "@ui-sdk/react/label"

import { cn } from "./lib/cn.ts"

export type LabelProps = Omit<ComponentProps<typeof LabelPrimitive>, "className"> & {
  readonly className?: string
}

/** Names any control by `htmlFor`, including groups and sliders, and moves focus into it on press. */
export function Label({ className, ...props }: LabelProps) {
  return (
    <LabelPrimitive
      {...props}
      className={cn(
        "inline-flex items-center gap-2.5 text-[13px] font-medium text-fg select-none",
        // The label dims the whole row once; checkbox, switch and radio skip their own dimming inside a
        // label (`not-in-[label]`), so a disabled control never fades twice.
        "has-[:disabled,[data-disabled]]:cursor-not-allowed has-[:disabled,[data-disabled]]:opacity-45",
        className
      )}
    />
  )
}
