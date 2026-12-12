import { cn } from "@envoyos/tide-ui/lib/cn"

import { DropMark } from "@envoyos/tide-ui/tide/logo"

export function Mark({ size = 22 }: { readonly size?: number }) {
  return <DropMark size={size} className="text-ink" />
}

/** The mark and "tide UI". `wordmarkClassName` lets the sidebar fade the words in its icon rail. */
export function Logo({ wordmarkClassName }: { readonly wordmarkClassName?: string }) {
  return (
    <span className="flex items-center gap-2 text-ink">
      <DropMark size={22} className="shrink-0" />
      <span
        className={cn(
          "font-display text-[17px] font-semibold tracking-[-0.025em] whitespace-nowrap",
          wordmarkClassName
        )}
      >
        tide <span className="text-fg-subtle">UI</span>
      </span>
    </span>
  )
}
