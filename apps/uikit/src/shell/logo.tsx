import { cn } from "@envoyos/ui/lib/cn"

import { BrandMark } from "@envoyos/ui/logo"

export function Mark({ size = 22 }: { readonly size?: number }) {
  return <BrandMark size={size} className="text-ink" />
}

/** The mark and "workspace UI". `wordmarkClassName` lets the sidebar fade the words in its icon rail. */
export function Logo({ wordmarkClassName }: { readonly wordmarkClassName?: string }) {
  return (
    <span className="flex items-center gap-2 text-ink">
      <BrandMark size={22} className="shrink-0" />
      <span
        className={cn(
          "font-display text-[17px] font-semibold tracking-[-0.025em] whitespace-nowrap",
          wordmarkClassName
        )}
      >
        workspace <span className="text-fg-subtle">UI</span>
      </span>
    </span>
  )
}
