/**
 * A small info button that opens a short explanation, for help most visits do not need.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { InfoIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx"

/**
 * Props for `InfoTip`. `label` names the button for screen readers, such as "About backups".
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type InfoTipProps = {
  readonly label: string
  readonly className?: string
  readonly children: ReactNode
}

/**
 * Opens on press rather than hover, so it works on touch screens and can hold a link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InfoTip({ label, className, children }: InfoTipProps) {
  return (
    <Popover>
      <PopoverTrigger
        bare
        aria-label={label}
        className={cn(
          "relative grid size-5 shrink-0 cursor-pointer place-items-center rounded-full text-icon transition-colors before:absolute before:-inset-3 hover:text-fg data-open:text-fg",
          className
        )}
      >
        <InfoIcon aria-hidden="true" size={14} />
      </PopoverTrigger>
      <PopoverContent className="grid max-w-72 gap-2 p-3 text-xs leading-5 text-pretty text-fg-muted">
        {children}
      </PopoverContent>
    </Popover>
  )
}
