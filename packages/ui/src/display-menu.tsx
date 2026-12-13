import type { ReactNode } from "react"
import { toggleFilter, toolButton } from "./filter-menu.tsx"
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx"
import { ViewIcon } from "./view-icon.tsx"
const layouts = [
  ["List", "list"],
  ["Board", "board"],
  ["Timeline", "timeline"]
] as const

export type ViewLayout = typeof layouts[number][0]
export function LayoutPicker(
  { value, change, board = true, timeline = true }: {
    value: ViewLayout
    change: (layout: ViewLayout) => void
    board?: boolean
    timeline?: boolean
  }
) {
  return (
    <div className="-mx-1.5 flex gap-1.5" role="group" data-slot="layout-picker" aria-label="Layout">
      {layouts.filter(([name]) => name === "Board" ? board : name === "Timeline" ? timeline : true).map((
        [name, icon]
      ) => (
        <button
          key={name}
          type="button"
          aria-pressed={value === name}
          className="surface-control focus-ring inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 leading-[normal] text-fg-muted font-medium"
          onClick={() => change(name)}
        >
          <ViewIcon name={icon} size={14} />
          {name}
        </button>
      ))}
    </div>
  )
}
export function PropertyPicker(
  { options, hidden, change }: {
    options: ReadonlyArray<{ field: string; label: string }>
    hidden: ReadonlyArray<string>
    change: (hidden: Array<string>) => void
  }
) {
  return (
    <div role="group" aria-label="Display properties" className="flex flex-wrap gap-[5px]">
      {options.map(({ field, label }) => (
        <button
          key={field}
          type="button"
          aria-pressed={!hidden.includes(field)}
          data-property=""
          className="surface-control focus-ring h-6 rounded-full px-2 text-fg-muted font-medium"
          onClick={() => change(toggleFilter(hidden, field))}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
export function DisplayProperties({ children }: { children: ReactNode }) {
  return (
    <div className="border-t-[0.5px] border-hairline px-4 pt-4 pb-3">
      {children}
    </div>
  )
}
export function DisplayMenu(
  { changed, reset, children }: { changed: boolean; reset: () => void; children: ReactNode }
) {
  return (
    <Popover>
      <PopoverTrigger bare aria-label="Display options" title="Display options" className={toolButton + " relative"}>
        <ViewIcon name="display" size={14} />
        {changed && (
          <span className="absolute top-[0.5px] right-[0.5px] z-10 size-[7px] rounded-full bg-accent-solid" />
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Display options"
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
              aria-label="Reset to default"
              className="rounded-md px-2 py-1 font-medium hover:bg-hover"
              onClick={reset}
            >
              Reset
            </button>
          </footer>
        )}
      </PopoverContent>
    </Popover>
  )
}
