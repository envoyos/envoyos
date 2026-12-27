/**
 * The buttons that change how a trace's steps are shown.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { SlidersHorizontalIcon } from "@envoyos/ui/icons"

import type { WaterfallView } from "../hooks/useWaterfallView.ts"
import type { Signal } from "../model/signal.ts"
import { readsDatabase } from "../model/traceTiming.ts"

/**
 * Fold and zoom sit in the open, the rest under View.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WaterfallControls({ rows, view }: { rows: ReadonlyArray<Signal>; view: WaterfallView }) {
  const ids = new Set(rows.map((row) => row.span).filter(Boolean))
  const parents = new Set(rows.map((row) => row.parent).filter((parent) => parent && ids.has(parent)))

  return (
    <div className="flex items-center gap-1.5">
      {!view.longestFirst && parents.size > 0 && (
        <Button size="sm" variant="ghost" onClick={() => view.setFolds(view.folds.size ? new Set() : parents)}>
          {view.folds.size ? "Expand all" : "Collapse all"}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => view.setZoom(!view.zoom)}>
        {view.zoom ? "Fit width" : "Zoom in"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger size="sm" variant="ghost">
          <SlidersHorizontalIcon size={14} />View
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuCheckboxItem value="longest" checked={view.longestFirst} onCheckedChange={view.setLongestFirst}>
            Longest first
          </DropdownMenuCheckboxItem>
          {rows.some(readsDatabase) && (
            <DropdownMenuCheckboxItem value="database" checked={view.database} onCheckedChange={view.setDatabase}>
              Database steps only
            </DropdownMenuCheckboxItem>
          )}
          <DropdownMenuCheckboxItem value="wide" checked={view.wide} onCheckedChange={view.setWide}>
            More room for names
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem value="details" checked={view.details} onCheckedChange={view.setDetails}>
            Step details
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
