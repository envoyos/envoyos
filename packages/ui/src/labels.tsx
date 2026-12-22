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
 * @category labels
 * @stability unstable
 * @since 0.0.1
 */
export interface UiLabels {
  /** "Close", on dialog, drawer, sheet and toast close buttons and in the command footer. */
  readonly close: string
  /** "Clear", on input and combobox clear buttons. */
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
  /** "Columns". */
  readonly columns: string
  /** "Show columns". */
  readonly showColumns: string
  /** "Nothing here yet", for an empty table. */
  readonly emptyTable: string
  /** "No matches", for a table search that finds nothing. */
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
  /** "members", beside a name card's count. */
  readonly members: string
  /** "Total", in the donut chart's centre. */
  readonly total: string
  /** "Last <count> samples, minimum <min>, maximum <max>", naming a sparkline that has no label. */
  readonly samples: (count: number, min: number, max: number) => string
}

// Defaults live beside each component, so a landing pays only for the text its own components use.
const UiLabelsContext = createContext<Partial<UiLabels>>({})

/**
 * Replaces some or all of the kit's text below it. Fields it leaves out keep the nearest outer provider's text, or
 * the English default. A caller's own `aria-label` or label prop still wins over both. Pass a stable `labels`
 * object, such as a module constant, so the components below do not re-render on every render of the provider.
 * @category labels
 * @stability unstable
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
 * @category labels
 * @stability unstable
 * @since 0.0.1
 */
export function useUiLabels(): Partial<UiLabels> {
  return use(UiLabelsContext)
}
