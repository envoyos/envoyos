/**
 * The floating bar that holds bulk actions while rows are selected.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { RowData } from "@tanstack/react-table"
import { AnimatePresence, m } from "motion/react"
import { type ReactNode, type RefObject, useEffect, useRef } from "react"
import { TextMorph } from "torph/react"

import { XIcon } from "../icons.tsx"
import { useUiLabels } from "../labels.tsx"
import { cn } from "../lib/cn.ts"
import { KitMotion } from "../lib/lazy-motion.tsx"
import { cssBezier, ease } from "../lib/motion.ts"
import type { DataTableRow } from "./columns.tsx"

const SNAPPY = cssBezier(ease.snappy)

const BAR = {
  initial: { y: 24, opacity: 0, scale: 0.96 },
  animate: { y: 0, opacity: 1, scale: 1 },
  exit: { y: 24, opacity: 0, scale: 0.96 },
  transition: { type: "spring", stiffness: 520, damping: 38 }
} as const

/**
 * Floating bar at the bottom of the table that shows the selected count, the caller's bulk actions and a clear
 * button. It animates in and out, and when it closes with focus inside it, focus returns to the table.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BulkBar<TData extends RowData>({
  selected,
  actions,
  onClear,
  table
}: {
  readonly selected: ReadonlyArray<DataTableRow<TData>>
  readonly actions: ((rows: ReadonlyArray<DataTableRow<TData>>) => ReactNode) | undefined
  readonly onClear: () => void
  /** Takes focus back when the bar closes with focus inside it. */
  readonly table: RefObject<HTMLElement | null>
}) {
  const labels = useUiLabels()
  const bar = useRef<HTMLDivElement>(null)
  const count = selected.length

  // The bar unmounts once nothing is selected; keep keyboard focus in the table instead of dropping it on the page.
  useEffect(() => {
    if (count === 0 && bar.current?.contains(document.activeElement)) {
      table.current?.focus()
    }
  }, [count, table])

  return (
    <KitMotion>
      <AnimatePresence>
        {count > 0 ?
          (
            <m.div
              key="bulk"
              ref={bar}
              {...BAR}
              className="absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-1 rounded-full bg-overlay p-1.5 pl-4 text-white shadow-menu"
            >
              <span className="pr-2 text-sm font-medium tabular whitespace-nowrap">
                <TextMorph ease={SNAPPY}>{labels.selectedCount?.(count) ?? count + " selected"}</TextMorph>
              </span>
              {actions?.(selected)}
              <button
                type="button"
                onClick={onClear}
                aria-label={labels.clearSelection ?? "Clear selection"}
                className="grid size-8 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-ring @max-[640px]/grid:size-9"
              >
                <XIcon aria-hidden="true" className="size-4" />
              </button>
            </m.div>
          ) :
          null}
      </AnimatePresence>
    </KitMotion>
  )
}

/**
 * A dark-bar action button for `bulkActions`.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataTableAction({
  children,
  onClick,
  tone = "default"
}: {
  readonly children: ReactNode
  readonly onClick?: () => void
  readonly tone?: "default" | "danger"
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-[background-color,scale] duration-150 hover:bg-white/10 focus-ring [&_svg]:size-4",
        // Phones fit only the icons in the bar. Zero-size text stays in the accessible name, which
        // `sr-only` can't do for a bare text child.
        "@max-[640px]/grid:size-9 @max-[640px]/grid:justify-center @max-[640px]/grid:gap-0 @max-[640px]/grid:px-0 @max-[640px]/grid:text-[0px]",
        // The bar is dark in both themes, so danger needs its own light red here.
        tone === "danger" ? "text-danger-on-overlay" : "text-on-solid"
      )}
    >
      {children}
    </button>
  )
}
