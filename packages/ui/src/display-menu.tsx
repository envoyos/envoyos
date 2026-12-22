/**
 * The display options popover of a collection: layout, grouping, ordering and visible properties.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { type MenuOption, toggleFilter, toolButton } from "./filter-menu.tsx"
import { TableIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx"
import { ViewIcon } from "./view-icon.tsx"

const layouts = [
  ["Table", "table"],
  ["Board", "board"],
  ["Timeline", "timeline"]
] as const

/**
 * A collection layout.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type ViewLayout = typeof layouts[number][0]

/**
 * Pick the table, board or timeline layout. Board and Timeline turn off when the collection has no field for them.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function LayoutPicker(
  { value, onValueChange, board = true, timeline = true }: {
    readonly value: ViewLayout | "Default"
    readonly onValueChange: (layout: ViewLayout) => void
    readonly board?: boolean
    readonly timeline?: boolean
  }
) {
  const labels = useUiLabels()
  const names: Record<ViewLayout, string> = {
    Table: labels.layoutTable ?? "Table",
    Board: labels.layoutBoard ?? "Board",
    Timeline: labels.layoutTimeline ?? "Timeline"
  }

  return (
    <div
      className="-mx-1.5 flex gap-1.5"
      role="group"
      data-slot="layout-picker"
      aria-label={labels.layout ?? "Layout"}
    >
      {layouts.map(([name, icon]) => (
        <button
          key={name}
          type="button"
          aria-pressed={value === name}
          disabled={name === "Board" ? !board : name === "Timeline" && !timeline}
          title={name === "Board" && !board
            ? labels.noGroupingFields ?? "No grouping fields available"
            : name === "Timeline" && !timeline
            ? labels.noDateFields ?? "No date fields available"
            : undefined}
          className="surface-control focus-ring disabled:opacity-45 inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 leading-[normal] text-fg-muted font-medium"
          onClick={() => onValueChange(name)}
        >
          {icon === "table" ? <TableIcon size={14} /> : <ViewIcon name={icon} size={14} />}
          {names[name]}
        </button>
      ))}
    </div>
  )
}

/**
 * Toggle which properties a collection shows. `hidden` holds the values of the properties turned off.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function PropertyPicker(
  { options, hidden, onValueChange }: {
    readonly options: ReadonlyArray<MenuOption>
    readonly hidden: ReadonlyArray<string>
    readonly onValueChange: (hidden: ReadonlyArray<string>) => void
  }
) {
  const labels = useUiLabels()

  return (
    <div
      role="group"
      aria-label={labels.displayProperties ?? "Display properties"}
      className="flex flex-wrap gap-[5px]"
    >
      {options.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={!hidden.includes(value)}
          data-property=""
          className="surface-control focus-ring h-6 rounded-full px-2 text-fg-muted font-medium"
          onClick={() => onValueChange(toggleFilter(hidden, value))}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * The lower section of the display options, below a rule.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DisplayProperties({ children }: { readonly children: ReactNode }) {
  return (
    <div className="border-t-[0.5px] border-hairline px-4 pt-4 pb-3">
      {children}
    </div>
  )
}

/**
 * The display options button and popover. A dot on the button and a Reset button show while `changed`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DisplayMenu(
  { changed, onReset, children }: {
    readonly changed: boolean
    readonly onReset: () => void
    readonly children: ReactNode
  }
) {
  const labels = useUiLabels()
  const name = labels.displayOptions ?? "Display options"

  return (
    <Popover>
      <PopoverTrigger bare aria-label={name} title={name} className={cn(toolButton, "relative")}>
        <ViewIcon name="display" size={14} />
        {changed && (
          <span className="absolute top-[0.5px] right-[0.5px] z-10 size-[7px] rounded-full bg-accent-solid" />
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label={name}
        sideOffset={4}
        data-surface="popover"
        align="end"
        className="w-[331px] p-0 text-xs leading-4"
      >
        {children}
        {changed && (
          <footer className="flex h-9 items-center justify-end border-t-[0.5px] border-border-strong px-3">
            <button
              type="button"
              aria-label={labels.resetToDefault ?? "Reset to default"}
              className="rounded-md px-2 py-1 font-medium hover:bg-hover"
              onClick={onReset}
            >
              {labels.reset ?? "Reset"}
            </button>
          </footer>
        )}
      </PopoverContent>
    </Popover>
  )
}
