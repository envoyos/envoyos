import { type ReactNode, useState, useSyncExternalStore } from "react"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSearch,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "./dropdown-menu.tsx"
import { ChevronDownIcon, PlusIcon, X } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { ViewIcon } from "./view-icon.tsx"

const trigger =
  "inline-flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg data-open:bg-selected data-open:text-fg"

function plain(_label: string, value: string) {
  return value.replaceAll("_", " ")
}

interface Options {
  renderValue?: (label: string, value: string) => ReactNode
  raised?: boolean
  label: string
  value: string
  options: ReadonlyArray<string>
  change: (value: string) => void
}

function Choices({ renderValue = plain, label, value, options, change }: Options) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-label={label}
        value={value}
        onValueChange={(next) => {
          if (next !== null) change(next)
        }}
      >
        {options.map((item) => (
          <DropdownMenuRadioItem closeOnSelect key={item} value={item}>
            {renderValue(label, item)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  )
}

/**
 * Show the active option beside its trigger.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ViewMenu(props: Options) {
  const shown = props.renderValue?.(props.label, props.value) ?? props.value

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={props.label + ", " + (typeof shown === "string" ? shown : props.value)}
        className={props.raised
          ? "surface-control inline-flex items-center justify-self-end justify-between gap-0.5 rounded-md min-w-[100px] max-w-[145px] w-fit h-6 pl-2 pr-1 font-[450] text-fg [&_span]:truncate [&_svg]:shrink-0 [&_svg]:text-fg-muted"
          : trigger}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {shown}
        </span>
        <ChevronDownIcon size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <Choices {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface FilterOptions extends Pick<Options, "label" | "options" | "renderValue"> {
  value: ReadonlyArray<string>
  change: (next: ReadonlyArray<string>) => void
}

export function toggleFilter(values: ReadonlyArray<string>, value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

export function FilterMenu({ all, ...props }: FilterOptions & { all: string }) {
  const { label, value, renderValue = plain } = props
  return (
    <DropdownMenu>
      <DropdownMenuTrigger bare aria-label={[label, ...value].join(", ")} className={trigger}>
        {value.length === 0
          ? all
          : value.length === 1
          ? renderValue(label, value[0]!)
          : label + " (" + value.length + ")"}
        <ChevronDownIcon size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <FilterChoices {...props} all={all} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function FilterChoices(
  { label, options, value, change, all, selectedFirst, renderValue = plain }: FilterOptions & {
    all?: string
    selectedFirst?: boolean
  }
) {
  const [term, setTerm] = useState("")
  const filtered = [...new Set([...options, ...value])].filter((v) =>
    v.toLowerCase().replaceAll("_", " ").includes(term.toLowerCase())
  )
  const checked = filtered.filter((item) => value.includes(item))
  const unchecked = filtered.filter((item) => !value.includes(item))
  function choice(item: string) {
    return (
      <DropdownMenuCheckboxItem
        indicator="start"
        key={item}
        value={item}
        checked={value.includes(item)}
        className="gap-2 rounded-md [&_[data-status]]:text-[13px] [&_[data-status]]:text-inherit"
        onCheckedChange={() => change(toggleFilter(value, item))}
      >
        {renderValue(label, item)}
      </DropdownMenuCheckboxItem>
    )
  }
  return (
    <DropdownMenuGroup>
      <DropdownMenuSearch placeholder={label} value={term} onChange={setTerm} />
      {all && !term && (
        <DropdownMenuCheckboxItem indicator="start" checked={!value.length} value="" onCheckedChange={() => change([])}>
          {all}
        </DropdownMenuCheckboxItem>
      )}
      {selectedFirst && !term
        ? (
          <>
            {checked.map(choice)}
            {!!checked.length && !!unchecked.length && <DropdownMenuSeparator />}
            {unchecked.map(choice)}
          </>
        )
        : filtered.map(choice)}
      {!filtered.length && <p className="px-2 py-3 text-xs text-fg-muted">No matches</p>}
    </DropdownMenuGroup>
  )
}

// The field menu, date field and range picker need room to open side by side.
const narrow = "(max-width: 660px)"
function watchWidth(change: () => void) {
  const query = window.matchMedia(narrow)
  query.addEventListener("change", change)
  return () => query.removeEventListener("change", change)
}

export function useFilterPresentation() {
  return useSyncExternalStore(watchWidth, () => window.matchMedia(narrow).matches, () => false) ? "sheet" : "auto"
}

const segment = "inline-flex min-w-0 items-center gap-1 px-1.5 hover:bg-hover focus-ring"
export const filterSurface = "w-[181px] min-w-0 [&_[role^=menuitem]]:rounded-md"

export function FilterChip(
  { label, positive = "is", negative = "is not", excluded, onExclude, onRemove, summary, children, className }: {
    label: string
    positive?: string
    negative?: string
    excluded: boolean
    onExclude: (value: boolean) => void
    onRemove: () => void
    summary: ReactNode
    children: ReactNode
    className?: string
  }
) {
  return (
    <div className="inline-flex h-6 text-xs max-w-full divide-x-[0.5px] divide-border-strong overflow-hidden rounded-md border-[0.5px] border-border-strong bg-field font-normal">
      <span className="flex shrink-0 items-center px-1.5">{label}</span>
      <DropdownMenu>
        <DropdownMenuTrigger bare className={segment + " shrink-0 text-fg-muted"}>
          {excluded ? negative : positive}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-40">
          <DropdownMenuRadioGroup
            aria-label={label}
            value={excluded ? "exclude" : "include"}
            onValueChange={(next) => {
              if (next !== null) onExclude(next === "exclude")
            }}
          >
            <DropdownMenuRadioItem closeOnSelect value="include">{positive}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem closeOnSelect value="exclude">{negative}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger
          bare
          aria-label={"Edit " + label + " filter"}
          className={segment + " max-w-56 overflow-hidden"}
        >
          {summary}
        </DropdownMenuTrigger>
        <DropdownMenuContent className={cn(filterSurface, className)} align="start">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        className={segment + " shrink-0 text-fg-muted hover:text-fg"}
        aria-label={"Remove " + label + " filter"}
        onClick={onRemove}
      >
        <X size={13} />
      </button>
    </div>
  )
}
export const toolButton =
  "surface-control grid size-7 shrink-0 place-items-center rounded-full px-0.5 text-xs font-medium leading-[normal] text-icon dark:text-fg-subtle"

export function AddFilterMenu({ children, secondary = false, title, ...state }: {
  children: ReactNode
  secondary?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title?: string
}) {
  return (
    <DropdownMenu presentation={useFilterPresentation()} {...state}>
      <DropdownMenuTrigger
        bare
        aria-label={secondary ? "Add another filter" : "Add filter"}
        title={title ?? (secondary ? "Add another filter" : "Add filter")}
        className={secondary ? "grid size-6 place-items-center rounded-md text-fg-muted hover:bg-hover" : toolButton}
      >
        {secondary ? <PlusIcon size={14} /> : <ViewIcon name="filter" size={14} />}
      </DropdownMenuTrigger>
      <DropdownMenuContent className={filterSurface} align={secondary ? "start" : "end"}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Show a sample beside the total, keeping the chip width bounded. */
export function FilterSummary({ values, plural, renderMark }: {
  values: ReadonlyArray<string>
  plural: string
  renderMark: (value: string) => ReactNode
}) {
  return (
    <>
      <span aria-hidden="true" className="flex -space-x-1">
        {values.slice(0, 3).map((value) => (
          <span className="grid place-items-center rounded-full bg-panel ring-1 ring-panel" key={value}>
            {renderMark(value)}
          </span>
        ))}
      </span>
      {values.length} {plural}
    </>
  )
}
