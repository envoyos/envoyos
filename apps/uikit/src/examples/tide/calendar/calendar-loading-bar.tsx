// Adapted from calendarcn (src/components/calendar-loading-bar.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn

import { cn } from "@envoyos/ui/lib/cn"

/**
 * A thin sweeping bar along the bottom of the header while posts load, instead of a blank grid. It takes no pointer
 * events, so the grid under it stays usable.
 */
export function CalendarLoadingBar({ className }: { readonly className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden", className)}>
      <progress aria-label="Loading posts" className="sr-only" />
      <div
        aria-hidden="true"
        className="h-full w-2/5 rounded-full bg-accent animate-[progress-sweep_1.2s_var(--ease-in-out)_infinite] motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-40"
      />
    </div>
  )
}
