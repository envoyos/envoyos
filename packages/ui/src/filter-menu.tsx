/**
 * Menus for collection views: one choice, a filter of many, applied filter chips and the add-filter button.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useState } from "react"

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
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { useMediaQuery } from "./lib/media-query.ts"
import { ViewIcon } from "./view-icon.tsx"

const trigger =
  "inline-flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg data-open:bg-selected data-open:text-fg"

/**
 * One choice in a view or filter menu. `value` is the id the caller stores; `label` is what the reader sees and hears.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface MenuOption {
  readonly value: string
  readonly label: string
}

interface ChoiceProps {
  /** Names the menu, as in "Status". */
  readonly label: string
  readonly options: ReadonlyArray<MenuOption>
  /** Draws an option, such as a status mark before its label. Its text should read as the option's `label`. */
  readonly renderOption?: (option: MenuOption) => ReactNode
}

/**
 * Options for values that are already the words a reader sees, such as "24h" or an operation name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const plainOptions = (values: ReadonlyArray<string>): ReadonlyArray<MenuOption> =>
  values.map((value) => ({ value, label: value }))

const plain = (option: MenuOption) => option.label

// A selected value may have left `options`, such as an app since uninstalled, so it falls back to its id.
const optionOf = (options: ReadonlyArray<MenuOption>, value: string): MenuOption =>
  options.find((option) => option.value === value) ?? { value, label: value }

/**
 * Props for `ViewMenu`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface ViewMenuProps extends ChoiceProps {
  readonly value: string
  readonly onValueChange: (value: string) => void
  /** A raised field for display settings, instead of the quiet toolbar trigger. */
  readonly raised?: boolean
}

/**
 * Show the active option beside its trigger. The trigger is named by the menu label and the option's label.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ViewMenu(
  { label, options, value, onValueChange, renderOption = plain, raised = false }: ViewMenuProps
) {
  const current = optionOf(options, value)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={label + ", " + current.label}
        className={raised
          ? "surface-control inline-flex items-center justify-self-end justify-between gap-0.5 rounded-md min-w-[100px] max-w-[145px] w-fit h-6 pl-2 pr-1 font-[450] text-fg [&_span]:truncate [&_svg]:shrink-0 [&_svg]:text-fg-muted"
          : trigger}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {renderOption(current)}
        </span>
        <ChevronDownIcon size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            aria-label={label}
            value={value}
            onValueChange={(next) => {
              if (typeof next === "string") onValueChange(next)
            }}
          >
            {options.map((option) => (
              <DropdownMenuRadioItem closeOnSelect key={option.value} value={option.value}>
                {renderOption(option)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Props for `FilterChoices`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface FilterChoicesProps extends ChoiceProps {
  /** The selected option values. */
  readonly value: ReadonlyArray<string>
  readonly onValueChange: (next: ReadonlyArray<string>) => void
  /** The label of the choice that clears the filter, such as "All statuses". */
  readonly all?: string
  /** List selected options before the rest, for editing an existing filter. */
  readonly selectedFirst?: boolean
}

/**
 * Add `value` to a selection, or take it out when it is already there.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function toggleFilter(values: ReadonlyArray<string>, value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

/**
 * A menu that picks any number of options. With nothing picked, the trigger shows `all`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterMenu(props: FilterChoicesProps & { readonly all: string }) {
  const { label, options, value, all, renderOption = plain } = props
  const labels = useUiLabels()
  const picked = value.map((item) => optionOf(options, item))
  const [first] = picked

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={label + ", " + (picked.length ? picked.map((option) => option.label).join(", ") : all)}
        className={trigger}
      >
        {first === undefined ?
          all :
          picked.length === 1 ?
          renderOption(first) :
          labels.pickedCount?.(label, picked.length) ?? label + " (" + picked.length + ")"}
        <ChevronDownIcon size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <FilterChoices {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The searchable checkbox list inside a filter menu, for callers that build their own menu around it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterChoices(
  { label, options, value, onValueChange, all, selectedFirst = false, renderOption = plain }: FilterChoicesProps
) {
  const labels = useUiLabels()
  const [term, setTerm] = useState("")
  const known = new Set(options.map((option) => option.value))
  const filtered = [...options, ...value.filter((item) => !known.has(item)).map((item) => optionOf(options, item))]
    .filter((option) => option.label.toLowerCase().includes(term.toLowerCase()))
  const checked = filtered.filter((option) => value.includes(option.value))
  const unchecked = filtered.filter((option) => !value.includes(option.value))

  const choice = (option: MenuOption) => (
    <DropdownMenuCheckboxItem
      indicator="start"
      key={option.value}
      value={option.value}
      checked={value.includes(option.value)}
      className="gap-2 rounded-md [&_[data-status]]:text-[13px] [&_[data-status]]:text-inherit"
      onCheckedChange={() => onValueChange(toggleFilter(value, option.value))}
    >
      {renderOption(option)}
    </DropdownMenuCheckboxItem>
  )

  return (
    <DropdownMenuGroup>
      <DropdownMenuSearch placeholder={label} value={term} onChange={setTerm} />
      {all && !term && (
        <DropdownMenuCheckboxItem
          indicator="start"
          checked={!value.length}
          value=""
          onCheckedChange={() => onValueChange([])}
        >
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
      {!filtered.length && <p className="px-2 py-3 text-xs text-fg-muted">{labels.noMatches ?? "No matches"}</p>}
    </DropdownMenuGroup>
  )
}

/**
 * How filter menus open at this width: as a sheet on narrow screens, where the field menu, date field and range
 * picker have no room side by side.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function useFilterPresentation() {
  return useMediaQuery("(max-width: 660px)") ? "sheet" : "auto"
}

const segment = "inline-flex min-w-0 items-center gap-1 px-1.5 hover:bg-hover focus-ring"

/**
 * The class of a filter editing surface, for menus that sit beside a FilterChip.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const filterSurface = "w-[181px] min-w-0 [&_[role^=menuitem]]:rounded-md"

/**
 * An applied filter: its field, an is or is-not switch, a summary that opens the editor, and a remove button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterChip(
  { label, positive: ownPositive, negative: ownNegative, excluded, onExclude, onRemove, summary, children, className }:
    {
      readonly label: string
      readonly positive?: string
      readonly negative?: string
      readonly excluded: boolean
      readonly onExclude: (value: boolean) => void
      readonly onRemove: () => void
      readonly summary: ReactNode
      readonly children: ReactNode
      readonly className?: string
    }
) {
  const labels = useUiLabels()
  const positive = ownPositive ?? labels.filterIs ?? "is"
  const negative = ownNegative ?? labels.filterIsNot ?? "is not"

  return (
    <div className="inline-flex h-6 text-xs max-w-full divide-x-[0.5px] divide-border-strong overflow-hidden rounded-md border-[0.5px] border-border-strong bg-field font-normal">
      <span className="flex shrink-0 items-center px-1.5">{label}</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          bare
          aria-label={labels.filterMode?.(label, excluded ? negative : positive) ??
            `${label} ${excluded ? negative : positive}`}
          className={cn(segment, "shrink-0 text-fg-muted")}
        >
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
          aria-label={labels.editFilter?.(label) ?? "Edit " + label + " filter"}
          className={cn(segment, "max-w-56 overflow-hidden")}
        >
          {summary}
        </DropdownMenuTrigger>
        <DropdownMenuContent className={cn(filterSurface, className)} align="start">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        className={cn(segment, "shrink-0 text-fg-muted hover:text-fg")}
        aria-label={labels.removeFilter?.(label) ?? "Remove " + label + " filter"}
        onClick={onRemove}
      >
        <X size={13} />
      </button>
    </div>
  )
}

/**
 * The class of a round collection toolbar button, such as the filter and display triggers.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const toolButton =
  "surface-control grid size-7 shrink-0 place-items-center rounded-full px-0.5 text-xs font-medium leading-[normal] text-icon dark:text-fg-subtle"

/**
 * The button that opens the field list for a new filter. `secondary` is the small plus after existing chips.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AddFilterMenu({ children, secondary = false, title, ...state }: {
  readonly children: ReactNode
  readonly secondary?: boolean
  readonly open?: boolean
  readonly onOpenChange?: (open: boolean) => void
  readonly title?: string
}) {
  const labels = useUiLabels()
  const name = secondary ? labels.addAnotherFilter ?? "Add another filter" : labels.addFilter ?? "Add filter"

  return (
    <DropdownMenu presentation={useFilterPresentation()} {...state}>
      <DropdownMenuTrigger
        bare
        aria-label={name}
        title={title ?? name}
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

/**
 * Show a sample beside the total, keeping the chip width bounded.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterSummary({ values, plural, renderMark }: {
  readonly values: ReadonlyArray<string>
  readonly plural: string
  readonly renderMark: (value: string) => ReactNode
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
