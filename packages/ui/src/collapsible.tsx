import type { ComponentProps } from "react"

import {
  Collapsible as CollapsibleRoot,
  CollapsiblePanel as CollapsiblePanelPrimitive,
  CollapsibleTrigger as CollapsibleTriggerPrimitive
} from "@ui-sdk/react/collapsible"
import { ChevronDownIcon } from "lucide-react"

import { cn } from "./lib/cn.ts"
import type { WithClass, WithNode } from "./lib/display-types.ts"

export function Collapsible({
  className,
  ...props
}: WithClass<ComponentProps<typeof CollapsibleRoot>>) {
  return <CollapsibleRoot {...props} className={cn("flex flex-col", className)} />
}

export type CollapsibleTriggerProps =
  & WithNode<
    ComponentProps<typeof CollapsibleTriggerPrimitive>
  >
  & {
    /** A trailing chevron that flips as the panel opens. */
    readonly chevron?: boolean
  }

export function CollapsibleTrigger({
  className,
  chevron = true,
  children,
  ...props
}: CollapsibleTriggerProps) {
  return (
    <CollapsibleTriggerPrimitive
      {...props}
      className={cn(
        "group/collapsible -mx-1 inline-flex items-center gap-1.5 rounded-xs px-1 text-[15px] font-medium text-fg-muted transition-colors duration-150 hover:text-fg focus-ring data-open:text-fg data-disabled:pointer-events-none data-disabled:opacity-45",
        className
      )}
    >
      {children}
      {chevron ?
        (
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 text-icon transition-[rotate,color] duration-[350ms] ease-swift group-hover/collapsible:text-fg group-data-open/collapsible:-rotate-180 group-data-open/collapsible:text-fg motion-reduce:transition-none"
            strokeWidth={2.2}
          />
        ) :
        null}
    </CollapsibleTriggerPrimitive>
  )
}

export function CollapsiblePanel({
  className,
  children,
  ...props
}: WithNode<ComponentProps<typeof CollapsiblePanelPrimitive>>) {
  return (
    <CollapsiblePanelPrimitive
      {...props}
      className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity,filter] duration-300 ease-snappy starting:h-0 starting:opacity-0 starting:blur-[2px] ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none"
    >
      <div className={className}>{children}</div>
    </CollapsiblePanelPrimitive>
  )
}
