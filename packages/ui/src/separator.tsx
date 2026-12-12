import type { ComponentProps, ReactNode } from "react"

import { Separator as SeparatorPrimitive } from "@ui-sdk/react/separator"

import { cn } from "./lib/cn.ts"
import type { WithClass } from "./lib/display-types.ts"

export type SeparatorProps = WithClass<ComponentProps<typeof SeparatorPrimitive>> & {
  /** Text in the middle of a horizontal rule, like "or". */
  readonly label?: ReactNode
}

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
