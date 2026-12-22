/**
 * Divider line, with optional centered text.
 * @stability unstable
 * @since 0.0.1
 */
import { Separator as SeparatorPrimitive } from "@ui-sdk/react/separator"
import type { ComponentProps, ReactNode } from "react"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Props for `Separator`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SeparatorProps = ClassNameProp<ComponentProps<typeof SeparatorPrimitive>> & {
  /** Text in the middle of a horizontal rule, like "or". */
  readonly label?: ReactNode
}

/**
 * A hairline rule. With `label` on a horizontal separator it draws a rule on each side of the text. A vertical
 * separator ignores `label`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Separator({ className, label, orientation, ...props }: SeparatorProps) {
  const line = cn(
    "shrink-0 bg-hairline data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px data-[orientation=vertical]:self-stretch",
    className
  )
  if (!label || orientation === "vertical") {
    return <SeparatorPrimitive {...props} {...(orientation ? { orientation } : {})} className={line} />
  }

  return (
    <div className="flex w-full items-center gap-3">
      <SeparatorPrimitive {...props} className={cn(line, "flex-1 bg-border-strong")} />
      <span className="text-[13px] font-medium text-fg-subtle">{label}</span>
      <SeparatorPrimitive className={cn(line, "flex-1 bg-border-strong")} />
    </div>
  )
}
