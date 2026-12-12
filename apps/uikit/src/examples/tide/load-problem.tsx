import { RotateCwIcon } from "lucide-react"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"

/** What couldn't load, in one line, and the way to try again. Sits where the content would have been. */
export function LoadProblem({
  children,
  onRetry,
  className
}: {
  /** What failed: "Unable to load this post." */
  readonly children: string
  readonly onRetry?: () => unknown
  readonly className?: string
}) {
  return (
    <output
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[10px] bg-bg-2 py-3 ps-4 pe-3 text-[14px] text-fg-muted",
        className
      )}
    >
      <span className="text-pretty">{children}</span>
      {onRetry === undefined ? null : (
        <Button variant="secondary" size="xs" onClick={onRetry}>
          <RotateCwIcon aria-hidden="true" />
          Try again
        </Button>
      )}
    </output>
  )
}
