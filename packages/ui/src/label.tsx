/**
 * The text label for a form control.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { Label as LabelPrimitive } from "@ui-sdk/react/label"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Props for `Label`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type LabelProps = ClassNameProp<ComponentProps<typeof LabelPrimitive>>

/**
 * Names any control by `htmlFor`, including groups and sliders, and moves focus into it on press.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
