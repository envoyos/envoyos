/**
 * The text the kit writes on its own controls, such as close buttons, pagination arrows and row checkboxes. An app
 * replaces any of it through `UiLabelsProvider`; each component falls back to its English default.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, type ReactNode, use, useMemo } from "react"

/**
 * Every string the kit writes on its own, with its English default. A function field builds its text from a value
 * the kit knows, such as a row's label or a count.
 * @stability unstable
 * @category labels
 * @since 0.0.1
 */
export interface UiLabels {
  /** "Close", on dialog, drawer, sheet and toast close buttons and in the command footer. */
  readonly close: string
  /** "Clear", on input, combobox and autocomplete clear buttons. */
  readonly clear: string
  /** "Clear search", on a search field's clear button. */
  readonly clearSearch: string
  /** "Search", for the command palette, sidebar search and table search. */
  readonly search: string
  /** "Show options", on the combobox trigger. */
  readonly showOptions: string
  /** "Remove <label>", on a chip's remove button. */
  readonly remove: (label: string) => string
  /** "Copied". */
  readonly copied: string
  /** "Couldn’t copy". */
  readonly copyFailed: string
  /** "Done", after a hold action confirms and for a finished progress step. */
  readonly done: string
  /** "Hold to confirm". */
  readonly holdToConfirm: string
  /** "Keep holding". */
  readonly keepHolding: string
  /** "Press again to confirm". */
  readonly pressAgainToConfirm: string
  /** "Navigate", in the command footer. */
  readonly navigate: string
  /** "Open", in the command footer. */
  readonly open: string
  /** "Select <rowLabel>", on a table row's checkbox. */
  readonly selectRow: (rowLabel: string) => string
  /** "Select all rows". */
  readonly selectAllRows: string
  /** "Select all rows on this page". */
  readonly selectPageRows: string
  /** "<count> selected", in the table's bulk bar. */
  readonly selectedCount: (count: number) => string
  /** "Clear selection". */
  readonly clearSelection: string
  /** "<count> rows", beside the table search. */
  readonly rowCount: (count: number) => string
  /** "Loading rows", announced while a table loads. */
  readonly loadingRows: string
  /** "Columns". */
  readonly columns: string
  /** "Show columns". */
  readonly showColumns: string
  /** "Nothing here yet", for an empty table. */
  readonly emptyTable: string
  /** "No matches", for a table search or a filter list that finds nothing. */
  readonly noMatches: string
  /** "Nothing matches “<query>”.", under `noMatches`. */
  readonly nothingMatches: (query: string) => string
  /** "Pagination", naming the pager. */
  readonly pagination: string
  /** "Previous page". */
  readonly previousPage: string
  /** "Next page". */
  readonly nextPage: string
  /** "Previous", beside the pager arrow and on the carousel arrow. */
  readonly previous: string
  /** "Next", beside the pager arrow and on the carousel arrow. */
  readonly next: string
  /** "Page <page>", on a carousel dot. */
  readonly page: (page: number) => string
  /** "Hide password". */
  readonly hidePassword: string
  /** "Show password". */
  readonly showPassword: string
  /** "Caps Lock". */
  readonly capsLock: string
  /** "Decrease", on a number input's step button. */
  readonly decrease: string
  /** "Increase", on a number input's step button. */
  readonly increase: string
  /** "Time", naming a time picker. */
  readonly time: string
  /** "<label> hour", naming the hour half of a split time picker. */
  readonly hourOf: (label: string) => string
  /** "<label> minute", naming the minute half of a split time picker. */
  readonly minuteOf: (label: string) => string
  /** "Minutes", the minute half's placeholder. */
  readonly minutes: string
  /** "<minute> min", naming a minute option. */
  readonly minuteOption: (minute: string) => string
  /** "Navigation", naming the sidebar. */
  readonly navigation: string
  /** "Toggle sidebar". */
  readonly toggleSidebar: string
  /** "Reorder <label>", on a reorder handle. */
  readonly reorder: (label: string) => string
  /** "Drag or use the up and down arrow keys.", describing a reorder handle. */
  readonly reorderHint: string
  /** "<label> moved to <position> of <total>", announced after a keyboard move. `position` counts from 1. */
  readonly moved: (label: string, position: number, total: number) => string
  /** "Waiting", for a pending progress step. */
  readonly waiting: string
  /** "In progress", for an active progress step. */
  readonly inProgress: string
  /** "Failed", for a failed progress step. */
  readonly failed: string
  /** "member" or "members", beside a name card's count, chosen by the count. */
  readonly members: (count: number) => string
  /** "<count> more", naming an avatar group's overflow chip. */
  readonly moreCount: (count: number) => string
  /** "Total", in the donut chart's centre. */
  readonly total: string
  /** "Last <count> samples, minimum <min>, maximum <max>", naming a sparkline that has no label. */
  readonly samples: (count: number, min: number, max: number) => string
  /** "Choose date", on the date picker's calendar button. */
  readonly chooseDate: string
  /** "Clear date", on the date picker's clear button. */
  readonly clearDate: string
  /** "Breadcrumb", naming a breadcrumb trail. */
  readonly breadcrumb: string
  /** "Hex color", naming the color picker's text field. */
  readonly hexColor: string
  /** "Presets", naming the color picker's swatches. */
  readonly colorPresets: string
  /** "Add filter", on the collection toolbar's filter button. */
  readonly addFilter: string
  /** "Add another filter", on the small plus after applied filters. */
  readonly addAnotherFilter: string
  /** "Edit <label> filter", on an applied filter's summary. */
  readonly editFilter: (label: string) => string
  /** "Remove <label> filter", on an applied filter's remove button. */
  readonly removeFilter: (label: string) => string
  /** "is", an applied filter's default include choice. */
  readonly filterIs: string
  /** "is not", an applied filter's default exclude choice. */
  readonly filterIsNot: string
  /** "<label> <mode>", naming a filter chip's "is" or "is not" button by its field. */
  readonly filterMode: (label: string, mode: string) => string
  /** "<label> (<count>)", a filter menu's trigger with more than one choice picked. */
  readonly pickedCount: (label: string, count: number) => string
  /** "Display options", on the collection toolbar's display button and its popover. */
  readonly displayOptions: string
  /** "Display options, changed", naming the display options button while settings differ from the defaults. */
  readonly displayOptionsChanged: string
  /** "Layout", naming the layout picker. */
  readonly layout: string
  /** "Table", "Board" and "Timeline", the layout picker's choices. */
  readonly layoutTable: string
  readonly layoutBoard: string
  readonly layoutTimeline: string
  /** "No grouping fields available", on a board choice the collection cannot show. */
  readonly noGroupingFields: string
  /** "No date fields available", on a timeline choice the collection cannot show. */
  readonly noDateFields: string
  /** "Display properties", naming the property picker. */
  readonly displayProperties: string
  /** "Reset", on the display options' reset button. */
  readonly reset: string
  /** "Reset to default", naming that button. */
  readonly resetToDefault: string
  /** "Changes made. Submit again.", announced when an edit during a form's check cancels its submit. */
  readonly submitAgain: string
  /** "Sort", naming the sort menu button. */
  readonly sort: string
}

// Defaults live beside each component, so a landing pays only for the text its own components use.
const UiLabelsContext = createContext<Partial<UiLabels>>({})

/**
 * Replaces some or all of the kit's text below it. Fields it leaves out keep the nearest outer provider's text, or
 * the English default. A caller's own `aria-label` or label prop still wins over both. Pass a stable `labels`
 * object, such as a module constant, so the components below do not re-render on every render of the provider.
 * @stability unstable
 * @category labels
 * @since 0.0.1
 */
export function UiLabelsProvider({ labels, children }: {
  readonly labels: Partial<UiLabels>
  readonly children: ReactNode
}) {
  const outer = use(UiLabelsContext)
  const merged = useMemo(() => ({ ...outer, ...labels }), [outer, labels])

  return <UiLabelsContext value={merged}>{children}</UiLabelsContext>
}

/**
 * The labels the nearest providers set for the calling component. A missing field means the component uses its
 * English default, listed on `UiLabels`.
 * @stability unstable
 * @category labels
 * @since 0.0.1
 */
export function useUiLabels(): Partial<UiLabels> {
  return use(UiLabelsContext)
}
