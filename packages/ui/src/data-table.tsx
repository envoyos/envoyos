import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useHotkey } from "@tanstack/react-hotkeys"
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import {
  type CellContext,
  type ColumnDef,
  columnFilteringFeature,
  type ColumnHelper,
  columnVisibilityFeature,
  type ColumnVisibilityState,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  type Header,
  type HeaderContext,
  type PaginationState,
  type Row,
  type RowData,
  rowPaginationFeature,
  rowSelectionFeature,
  type RowSelectionState,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  type SortingState,
  tableFeatures,
  useTable
} from "@tanstack/react-table"
import { useVirtualizer } from "@tanstack/react-virtual"

import { AnimatePresence, motion, MotionConfig } from "motion/react"
import { TextMorph } from "torph/react"
import { ArrowUpIcon, Columns3Icon, XIcon } from "./icons.tsx"

import { Checkbox } from "./checkbox.tsx"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "./dropdown-menu.tsx"
import { Empty } from "./empty.tsx"
import { useHaptics } from "./haptics.tsx"
import { SearchField } from "./input.tsx"
import { Kbd } from "./kbd.tsx"
import { cn } from "./lib/cn.ts"
import { cssBezier, ease, spring } from "./lib/motion.ts"
import { Pagination } from "./pagination.tsx"
import { SkeletonBox } from "./skeleton.tsx"
import { Spinner } from "./spinner.tsx"

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    text: sortFn_text,
    basic: sortFn_basic,
    datetime: sortFn_datetime
  },
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  columnVisibilityFeature,
  rowSelectionFeature,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel()
})

export type DataTableFeatures = typeof dataTableFeatures
export type DataTableRow<TData extends RowData> = Row<DataTableFeatures, TData>
export type DataTableCellContext<TData extends RowData, TValue = unknown> = CellContext<
  DataTableFeatures,
  TData,
  TValue
>
// oxlint-disable-next-line typescript/no-explicit-any -- mirrors ColumnHelper.columns, which mixes value types.
type AnyColumn<T extends RowData> = ColumnDef<DataTableFeatures, T, any>
export type DataTableColumns<TData extends RowData> = ReadonlyArray<AnyColumn<TData>>

export function dataTableColumns<TData extends RowData>(): ColumnHelper<DataTableFeatures, TData> {
  return createColumnHelper<DataTableFeatures, TData>()
}

const QueryContext = createContext("")

/** Bolds the part of `text` that matches the table's search. */
export function Highlight({ text }: { readonly text: string }) {
  const query = use(QueryContext).trim().toLowerCase()
  if (!query) {
    return text
  }
  const at = text.toLowerCase().indexOf(query)
  if (at === -1) {
    return text
  }
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[4px] bg-accent-100 px-px text-accent-800">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  )
}

type AnyHeader<TData extends RowData> = Header<DataTableFeatures, TData, unknown>

// Acts on the current page only, so the owner never selects rows they have not seen. A virtual table's
// page is every filtered row.
function SelectAll<TData extends RowData>({
  table
}: HeaderContext<DataTableFeatures, TData, unknown>) {
  const all = table.getIsAllPageRowsSelected()
  const some = table.getIsSomePageRowsSelected()
  const paginated = table.getPageCount() > 1
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => table.toggleAllPageRowsSelected(checked === true),
    [table]
  )
  return (
    <Checkbox
      aria-label={paginated ? "Select all rows on this page" : "Select all rows"}
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={toggle}
    />
  )
}

function SelectRow<TData extends RowData>({
  row,
  label
}: CellContext<DataTableFeatures, TData, unknown> & { readonly label: string }) {
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => row.toggleSelected(checked === true),
    [row]
  )
  return (
    <Checkbox
      aria-label={`Select ${label}`}
      checked={row.getIsSelected()}
      onCheckedChange={toggle}
      disabled={!row.getCanSelect()}
    />
  )
}

// Each checkbox is named after its row, so a screen reader hears "Select Alpha", not N times "Select row".
function selectionColumn<TData extends RowData>(rowLabel: (row: TData) => string) {
  return dataTableColumns<TData>().display({
    id: "select",
    header: SelectAll,
    cell: (context) => <SelectRow {...context} label={rowLabel(context.row.original)} />,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false
  })
}

const ARROW_UP = { rotate: 0, opacity: 1 } as const
const ARROW_DOWN = { rotate: 180, opacity: 1 } as const
const ARROW_IDLE = { rotate: 0, opacity: 0 } as const

function SortableHeader<TData extends RowData>({
  header,
  children
}: {
  readonly header: AnyHeader<TData>
  readonly children: ReactNode
}) {
  const sorted = header.column.getIsSorted()
  const toggle = header.column.getToggleSortingHandler()
  return (
    <button
      type="button"
      onClick={toggle}
      className="group/sort -mx-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-hover hover:text-ink focus-ring"
    >
      {children}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={sorted === "asc" ? ARROW_UP : sorted === "desc" ? ARROW_DOWN : ARROW_IDLE}
        transition={spring.snappy}
        className="grid size-4 place-items-center group-hover/sort:opacity-60!"
      >
        <ArrowUpIcon className="size-3.5" strokeWidth={2.25} />
      </motion.span>
    </button>
  )
}

function columnLabel<TData extends RowData>(column: AnyHeader<TData>["column"]): string {
  if (typeof column.columnDef.header === "string") return column.columnDef.header
  return column.id.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(
    /^./,
    (letter) => letter.toUpperCase()
  )
}

/**
 * How a cell sits in a phone card: the selection checkbox pinned top left, the first column as the
 * card's title, every other column as a label and value line.
 */
type CellRole = "select" | "title" | "field"

function cellRole(columnId: string, titleId: string | undefined): CellRole {
  return columnId === "select" ? "select" : columnId === titleId ? "title" : "field"
}

const CELL_ROLE: Record<CellRole, string> = {
  select:
    "w-12 pr-0 @max-[640px]/grid:absolute @max-[640px]/grid:top-3 @max-[640px]/grid:left-4 @max-[640px]/grid:flex @max-[640px]/grid:h-7 @max-[640px]/grid:w-auto @max-[640px]/grid:items-center @max-[640px]/grid:p-0",
  // The title column takes the width the others leave and truncates, down to a readable minimum, so
  // the table fits its card where it can and scrolls sideways only when it must.
  title:
    "@min-[640px]/grid:w-full @min-[640px]/grid:max-w-0 @min-[640px]/grid:min-w-[180px] @min-[640px]/grid:overflow-hidden @min-[640px]/grid:text-ellipsis @max-[640px]/grid:block @max-[640px]/grid:min-h-7 @max-[640px]/grid:min-w-0 @max-[640px]/grid:truncate @max-[640px]/grid:leading-7 @max-[640px]/grid:font-medium",
  field:
    "@max-[640px]/grid:flex @max-[640px]/grid:min-h-7 @max-[640px]/grid:items-center @max-[640px]/grid:justify-between @max-[640px]/grid:gap-4 @max-[640px]/grid:before:shrink-0 @max-[640px]/grid:before:text-[13px] @max-[640px]/grid:before:text-fg-muted @max-[640px]/grid:before:content-[attr(data-label)]"
}

// A component rather than an inline `<td>`, which jsx-a11y mistakes for an unlabelled control.
function BodyCell({
  label,
  className,
  children
}: {
  readonly label: string | undefined
  readonly className: string
  readonly children: ReactNode
}) {
  return (
    <td role="cell" data-label={label} className={className}>
      {children}
    </td>
  )
}

const ROW =
  "@max-[640px]/grid:relative @max-[640px]/grid:flex @max-[640px]/grid:flex-col @max-[640px]/grid:gap-0.5 @max-[640px]/grid:px-4 @max-[640px]/grid:py-3 @max-[640px]/grid:[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
/** Room on the left of a phone card for the pinned checkbox. */
const SELECTABLE_ROW = "@max-[640px]/grid:pl-13"

const CELL =
  "h-11 px-3 whitespace-nowrap @min-[640px]/grid:first:pl-4 @min-[640px]/grid:last:pr-4 text-fg [tr+tr>&]:shadow-[inset_0_1px_0_var(--color-hairline)] @max-[640px]/grid:h-auto @max-[640px]/grid:px-0 @max-[640px]/grid:[tr+tr>&]:shadow-none"

const BAR = {
  initial: { y: 24, opacity: 0, scale: 0.96 },
  animate: { y: 0, opacity: 1, scale: 1 },
  exit: { y: 24, opacity: 0, scale: 0.96 },
  transition: { type: "spring", stiffness: 520, damping: 38 }
} as const

/** Controls that handle Escape themselves. */
const ESCAPE_OWNERS = "input, textarea, select, [contenteditable], [role=menu], [role=listbox], [role=dialog]"

const ROW_HEIGHT = 44
/** A phone card's first guess before it is measured: title plus four label lines. */
const CARD_HEIGHT = 168
const CARD_BREAKPOINT = 640
const SNAPPY = cssBezier(ease.snappy)
const SKELETON_WIDTHS = ["62%", "48%", "70%", "40%", "56%", "66%"] as const

export type DataTableProps<TData extends RowData> = {
  readonly data: ReadonlyArray<TData>
  readonly columns: DataTableColumns<TData>
  readonly getRowId: (row: TData) => string
  /** Names the table for screen readers. */
  readonly label: string
  readonly searchPlaceholder?: string
  /** `false` drops the search and the row count, for a short table that reads at a glance. */
  readonly searchable?: boolean
  /** Renders in the floating bar while rows are selected. Receives only the selected rows the search shows. */
  readonly bulkActions?: (rows: ReadonlyArray<DataTableRow<TData>>) => ReactNode
  /** Virtualize every row in a scroller this tall instead of paginating. */
  readonly virtualHeight?: number
  readonly pageSize?: number
  readonly loading?: boolean
  readonly preferences?: {
    readonly sorting: ReadonlyArray<{ readonly id: string; readonly desc: boolean }> | undefined
    readonly hidden: ReadonlyArray<string> | undefined
    readonly sort: (next: SortingState) => void
    readonly hide: (next: ReadonlyArray<string>) => void
  }
  readonly initialSorting?: ReadonlyArray<{ readonly id: string; readonly desc: boolean }>
  readonly initialHidden?: ReadonlyArray<string>
  readonly toolbar?: ReactNode
  readonly className?: string
} & DataTableSelection<TData>

/** Selection adds a checkbox column and the bulk-action bar. Each checkbox is named "Select <rowLabel>". */
export type DataTableSelection<TData extends RowData> =
  | { readonly selectable?: false; readonly rowLabel?: (row: TData) => string }
  | {
    readonly selectable: true
    /** The row's name for its checkbox, like the invoice number or the person's name. Pass a stable function. */
    readonly rowLabel: (row: TData) => string
  }

/**
 * Sorting, debounced search, column visibility, selection, pagination or virtual scroll. Keys work while
 * the table has focus or the pointer: / search, j and k move, x selects. Escape clears the search from the
 * search field and the selection from the table.
 */
export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  label,
  searchPlaceholder = "Search",
  searchable = true,
  selectable = false,
  rowLabel,
  bulkActions,
  virtualHeight,
  pageSize = 8,
  loading = false,
  preferences,
  initialSorting,
  initialHidden,
  toolbar,
  className
}: DataTableProps<TData>) {
  const haptic = useHaptics()
  const root = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [debounced, debouncer] = useDebouncedValue(query, { wait: 180 }, (state) => ({
    isPending: state.isPending
  }))
  const [localSorting, setSorting] = useState<SortingState>(() =>
    (initialSorting ?? []).map((sort) => ({ id: sort.id, desc: sort.desc }))
  )
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [localVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(() =>
    Object.fromEntries((initialHidden ?? []).map((id) => [id, false]))
  )
  const sorting = useMemo(() => preferences?.sorting?.map((item) => ({ ...item })) ?? localSorting, [
    preferences?.sorting,
    localSorting
  ])
  const columnVisibility = useMemo(
    () => preferences?.hidden ? Object.fromEntries(preferences.hidden.map((id) => [id, false])) : localVisibility,
    [preferences?.hidden, localVisibility]
  )
  const [page, setPage] = useState<PaginationState>({ pageIndex: 0, pageSize })
  const [focused, setFocused] = useState(-1)
  const [active, setActive] = useState(false)
  const [edges, setEdges] = useState({ start: false, end: false })

  const allColumns = useMemo(
    () => (selectable && rowLabel ? [selectionColumn(rowLabel), ...columns] : columns),
    [columns, rowLabel, selectable]
  )
  const rows = useMemo(() => [...data], [data])
  const virtual = virtualHeight !== undefined
  const pagination = useMemo(
    () => (virtual ? { pageIndex: 0, pageSize: Math.max(rows.length, 1) } : page),
    [page, rows.length, virtual]
  )
  const state = useMemo(
    () => ({ sorting, rowSelection, columnVisibility, pagination, globalFilter: debounced }),
    [columnVisibility, debounced, pagination, rowSelection, sorting]
  )

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns,
    data: rows,
    getRowId,
    state,
    onSortingChange: (next) => {
      setPage((current) => ({ ...current, pageIndex: 0 }))
      setFocused(-1)
      if (preferences) preferences.sort(typeof next === "function" ? next(sorting) : next)
      else setSorting(next)
    },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: preferences ?
      (next) => {
        const visibility = typeof next === "function" ? next(columnVisibility) : next
        preferences.hide(Object.keys(visibility).filter((id) => visibility[id] === false))
      } :
      setColumnVisibility,
    onPaginationChange: (next) => {
      setPage(next)
      setFocused(-1)
    },
    // New data, such as a refetch after a mutation, keeps the page. A new search or sort starts over.
    autoResetPageIndex: false,
    globalFilterFn: "includesString",
    enableRowSelection: selectable
  })

  const visibleRows = table.getRowModel().rows
  const filteredCount = table.getFilteredRowModel().rows.length
  // Rows the search hides stay selected but drop out of the count and the bulk actions.
  const selected = table.getFilteredSelectedRowModel().rows

  // A wide window can still contain a narrow table inside a dialog or inspector.
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const element = root.current
    if (!virtual || !element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCompact(entry.contentRect.width < CARD_BREAKPOINT)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [virtual])

  // TanStack Virtual returns fresh functions each render by design; the table reads them per render.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: virtual ? visibleRows.length : 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => compact ? CARD_HEIGHT : ROW_HEIGHT,
    overscan: 8
  })
  useEffect(() => {
    if (virtual) virtualizer.measure()
  }, [compact, virtual, virtualizer])
  const items = virtualizer.getVirtualItems()
  const padTop = items[0]?.start ?? 0
  const padBottom = virtual ? virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0) : 0
  const rendered = virtual
    ? items.flatMap((item) => {
      const row = visibleRows[item.index]
      return row ? [{ row, index: item.index }] : []
    })
    : visibleRows.map((row, index) => ({ row, index }))

  const reveal = useCallback(
    (index: number) => {
      if (virtual) {
        virtualizer.scrollToIndex(index, { align: "auto" })
        return
      }
      scroller.current
        ?.querySelector(`[data-row-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" })
    },
    [virtual, virtualizer]
  )

  const move = useCallback(
    (step: number) => setFocused((current) => Math.min(Math.max(current + step, 0), visibleRows.length - 1)),
    [visibleRows.length]
  )

  // J and K move DOM focus, so a screen reader follows the row. Only a new index moves it: a re-render
  // while the owner tabs through the row's own controls must not pull focus back to the row.
  const shown = useRef(-1)
  useEffect(() => {
    if (focused === shown.current) return

    shown.current = focused
    if (focused < 0) return

    reveal(focused)
    const focus = () =>
      scroller.current?.querySelector<HTMLElement>(`[data-row-index="${focused}"]`)?.focus({ preventScroll: true })
    // A virtual row renders only once the scroll has brought it in.
    if (virtual) requestAnimationFrame(focus)
    else focus()
  }, [focused, reveal, virtual])

  // A focused table owns shortcuts even when the pointer moves over another table.
  useHotkey("/", () => search.current?.focus(), { enabled: active && searchable, conflictBehavior: "allow" })
  useHotkey("J", () => move(1), { enabled: active, conflictBehavior: "allow" })
  useHotkey("K", () => move(-1), { enabled: active, conflictBehavior: "allow" })
  useHotkey(
    "X",
    () => {
      const row = visibleRows[focused]
      if (selectable && row) {
        row.toggleSelected()
        haptic("selection")
      }
    },
    { enabled: active, conflictBehavior: "allow" }
  )
  // Escape is live while the table is only hovered, so decide from where it was pressed: the search
  // clears itself, the table clears the selection, and a field or popup elsewhere keeps both.
  useHotkey(
    "Escape",
    (event) => {
      const target = event.target

      if (target === search.current) {
        setQuery("")
        return
      }

      const inside = target === document.body || (target instanceof Node && root.current?.contains(target))
      if (!inside) return
      if (target instanceof Element && target.closest(ESCAPE_OWNERS)) return

      table.resetRowSelection()
      setFocused(-1)
    },
    { enabled: active, ignoreInputs: false, ignoreDefaultPrevented: true, conflictBehavior: "allow" }
  )

  const onQuery = useCallback((value: string) => {
    setQuery(value)
    setFocused(-1)
    setPage((current) => ({ ...current, pageIndex: 0 }))
  }, [])
  const clearSelection = useCallback(() => table.resetRowSelection(), [table])
  // The bar unmounts once nothing is selected; keep keyboard focus in the table instead of dropping it on the page.
  const selectedCount = selected.length
  useEffect(() => {
    if (selectedCount === 0 && bar.current?.contains(document.activeElement)) {
      root.current?.focus()
    }
  }, [selectedCount])
  const onPageChange = useCallback((next: number) => table.setPageIndex(next - 1), [table])
  const onColumnToggle = useCallback(
    (checked: boolean, details: { readonly value: string }) =>
      table.getColumn(details.value)?.toggleVisibility(checked),
    [table]
  )
  useEffect(() => {
    const element = root.current
    if (!element) {
      return undefined
    }
    const update = () => {
      const focused = document.activeElement?.closest("[data-shortcut-table]")
      setActive(focused ? focused === element : element.matches(":hover"))
    }
    update()
    document.addEventListener("focusin", update)
    document.addEventListener("focusout", update)
    element.addEventListener("pointerenter", update)
    element.addEventListener("pointerleave", update)
    return () => {
      document.removeEventListener("focusin", update)
      document.removeEventListener("focusout", update)
      element.removeEventListener("pointerenter", update)
      element.removeEventListener("pointerleave", update)
    }
  }, [])

  // Tracks which sides have hidden columns, so the scroller can fade those edges.
  useEffect(() => {
    const element = scroller.current
    if (!element) {
      return undefined
    }
    const measure = () => {
      const start = element.scrollLeft > 1
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
      setEdges((current) => (current.start === start && current.end === end ? current : { start, end }))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    // The table itself widens when columns are shown again.
    if (element.firstElementChild) {
      observer.observe(element.firstElementChild)
    }
    element.addEventListener("scroll", measure, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener("scroll", measure)
    }
  }, [])

  const hideable = table.getAllLeafColumns().filter((column) => column.getCanHide())
  const titleId = table.getVisibleLeafColumns().find((column) => column.id !== "select")?.id
  const pageCount = table.getPageCount()
  // Fewer rows after a refresh can leave the page past the end.
  useEffect(() => {
    if (page.pageIndex > 0 && page.pageIndex >= pageCount) {
      setPage((current) => ({ ...current, pageIndex: Math.max(pageCount - 1, 0) }))
    }
  }, [page.pageIndex, pageCount])
  const start = page.pageIndex * page.pageSize
  const scrollStyle = useMemo(
    () => (virtual ? { height: virtualHeight } : undefined),
    [virtual, virtualHeight]
  )
  const padTopStyle = useMemo(() => ({ height: padTop }), [padTop])
  const padBottomStyle = useMemo(() => ({ height: padBottom }), [padBottom])

  return (
    <QueryContext value={debounced}>
      {/* Reduced motion keeps the fades and drops the slide, scale and arrow spin. */}
      <MotionConfig reducedMotion="user">
        <section
          aria-label={label}
          ref={root}
          tabIndex={-1}
          data-shortcut-table=""
          className={cn("@container/grid relative flex min-w-0 w-full flex-col gap-3 outline-none", className)}
        >
          {!searchable && toolbar === undefined && hideable.length === 0 ?
            null :
            (
              <div className="flex flex-wrap items-center gap-2">
                {searchable ?
                  (
                    <>
                      <SearchField
                        ref={search}
                        value={query}
                        onValueChange={onQuery}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        className="min-w-0 basis-full @min-[640px]/grid:flex-1 @min-[640px]/grid:max-w-[320px]"
                        leading={debouncer.state.isPending ? <Spinner size={16} /> : null}
                        trailing={<Kbd size="sm" variant="soft">/</Kbd>}
                      />
                      <span className="px-1 text-sm text-fg-muted tabular">
                        <TextMorph>
                          {`${filteredCount.toLocaleString()} ${filteredCount === 1 ? "row" : "rows"}`}
                        </TextMorph>
                      </span>
                    </>
                  ) :
                  null}
                <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
                  {toolbar}
                  {hideable.length > 0 ?
                    (
                      <DropdownMenu onCheckedChange={onColumnToggle}>
                        <DropdownMenuTrigger variant="secondary" size="sm">
                          <Columns3Icon aria-hidden="true" />
                          Columns
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuGroup>
                            <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                            {hideable.map((column) => (
                              <DropdownMenuCheckboxItem
                                indicator="start"
                                key={column.id}
                                value={column.id}
                                checked={column.getIsVisible()}
                              >
                                {columnLabel(column)}
                              </DropdownMenuCheckboxItem>
                            ))}
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) :
                    null}
                </div>
              </div>
            )}

          <div className="panel-surface relative overflow-hidden rounded-xl bg-panel shadow-card">
            <div
              ref={scroller}
              data-overflow-start={edges.start || undefined}
              data-overflow-end={edges.end || undefined}
              style={scrollStyle}
              className={cn(
                "overflow-x-auto overscroll-contain transition-[padding] duration-150 ease-snappy",
                "data-overflow-start:[--fade-l:32px] data-overflow-end:[--fade-r:32px] [mask-image:linear-gradient(to_right,transparent,#000_var(--fade-l,0px),#000_calc(100%-var(--fade-r,0px)),transparent)]",
                virtual && "overflow-y-auto",
                selectable && selected.length > 0 && "pb-16"
              )}
            >
              {/* Phones stack each row into a card: the same table, laid out as blocks. A display other than the
                  table ones strips the implicit roles, so every part names its role. */}
              <table
                role="table"
                className="w-full border-separate border-spacing-0 text-left text-[13px] @max-[640px]/grid:block @min-[640px]/grid:min-w-[640px]"
              >
                <thead
                  role="rowgroup"
                  className="sticky top-0 z-10 @max-[640px]/grid:block @max-[640px]/grid:bg-bg-2/90 @max-[640px]/grid:shadow-[inset_0_-1px_0_var(--color-border)] @max-[640px]/grid:backdrop-blur-md"
                >
                  {table.getHeaderGroups().map((group) => (
                    <tr
                      key={group.id}
                      role="row"
                      className="@max-[640px]/grid:flex @max-[640px]/grid:h-11 @max-[640px]/grid:items-center @max-[640px]/grid:gap-x-3 @max-[640px]/grid:overflow-x-auto @max-[640px]/grid:px-4 @max-[640px]/grid:[mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)] @max-[640px]/grid:[scrollbar-width:none]"
                    >
                      {group.headers.map((header) => {
                        const sorted = header.column.getIsSorted()
                        return (
                          <th
                            key={header.id}
                            role="columnheader"
                            scope="col"
                            aria-sort={sorted === "asc"
                              ? "ascending"
                              : sorted === "desc"
                              ? "descending"
                              : undefined}
                            className={cn(
                              "h-9 bg-panel/90 px-3 text-xs @min-[640px]/grid:first:pl-4 @min-[640px]/grid:last:pr-4 font-medium tracking-normal whitespace-nowrap text-fg-muted shadow-[inset_0_-1px_0_var(--color-border)] backdrop-blur-md",
                              // On phones the header row is a sort bar: the select-all box, then the sortable columns.
                              "@max-[640px]/grid:flex @max-[640px]/grid:h-8 @max-[640px]/grid:shrink-0 @max-[640px]/grid:items-center @max-[640px]/grid:bg-transparent @max-[640px]/grid:px-0 @max-[640px]/grid:shadow-none @max-[640px]/grid:backdrop-blur-none",
                              header.column.id === "select" &&
                                "w-12 pr-0 @max-[640px]/grid:w-auto @max-[640px]/grid:pr-1",
                              header.column.id !== "select" && !header.column.getCanSort() && "@max-[640px]/grid:hidden"
                            )}
                          >
                            {header.isPlaceholder ? null : header.column.getCanSort() ?
                              (
                                <SortableHeader header={header}>
                                  <table.FlexRender header={header} />
                                </SortableHeader>
                              ) :
                              <table.FlexRender header={header} />}
                          </th>
                        )
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody role="rowgroup" className="@max-[640px]/grid:block">
                  {loading ?
                    (
                      SKELETON_WIDTHS.map((width, index) => (
                        <tr key={width + String(index)} role="row" className={cn(ROW, selectable && SELECTABLE_ROW)}>
                          {table.getVisibleLeafColumns().map((column) => {
                            const role = cellRole(column.id, titleId)
                            return (
                              <td
                                key={column.id}
                                role="cell"
                                data-label={role === "field" ? columnLabel(column) : undefined}
                                className={cn(
                                  CELL,
                                  CELL_ROLE[role],
                                  role === "title" && "@max-[640px]/grid:flex @max-[640px]/grid:items-center"
                                )}
                              >
                                <SkeletonBox
                                  width={column.id === "select" ? 20 : role === "field" ? 72 : width}
                                  height={12}
                                />
                              </td>
                            )
                          })}
                        </tr>
                      ))
                    ) :
                    (
                      <>
                        {virtual && padTop > 0 ? <tr aria-hidden="true" style={padTopStyle} /> : null}
                        {rendered.map(({ row, index }) => (
                          <tr
                            key={row.id}
                            role="row"
                            ref={virtual ? virtualizer.measureElement : undefined}
                            data-index={index}
                            data-row-index={index}
                            data-selected={row.getIsSelected() || undefined}
                            data-focused={index === focused || undefined}
                            tabIndex={index === focused ? 0 : -1}
                            className={cn(
                              ROW,
                              selectable && SELECTABLE_ROW,
                              "group/row outline-none transition-colors duration-100 hover:bg-hover data-focused:bg-hover data-selected:bg-accent-50 data-selected:hover:bg-accent-100/70"
                            )}
                          >
                            {row.getVisibleCells().map((cell, cellIndex) => {
                              const role = cellRole(cell.column.id, titleId)
                              return (
                                <BodyCell
                                  key={cell.id}
                                  label={role === "field" ? columnLabel(cell.column) : undefined}
                                  className={cn(
                                    CELL,
                                    CELL_ROLE[role],
                                    // The focused row's accent bar; phones show focus with the row fill alone.
                                    cellIndex === 0 &&
                                      "relative before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-accent before:opacity-0 before:transition-opacity group-data-focused/row:before:opacity-100 @max-[640px]/grid:before:hidden"
                                  )}
                                >
                                  <table.FlexRender cell={cell} />
                                </BodyCell>
                              )
                            })}
                          </tr>
                        ))}
                        {virtual && padBottom > 0 ? <tr aria-hidden="true" style={padBottomStyle} /> : null}
                      </>
                    )}
                </tbody>
              </table>
              {!loading && visibleRows.length === 0 ?
                (
                  <Empty
                    title={debounced ? "No matches" : "Nothing here yet"}
                    description={debounced ? `Nothing matches “${debounced}”.` : undefined}
                  />
                ) :
                null}
            </div>

            <AnimatePresence>
              {selectable && selected.length > 0 ?
                (
                  <motion.div
                    key="bulk"
                    ref={bar}
                    {...BAR}
                    className="absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-1 rounded-full bg-overlay p-1.5 pl-4 text-white shadow-menu"
                  >
                    <span className="pr-2 text-sm font-medium tabular whitespace-nowrap">
                      <TextMorph ease={SNAPPY}>{`${selected.length} selected`}</TextMorph>
                    </span>
                    {bulkActions?.(selected)}
                    <button
                      type="button"
                      onClick={clearSelection}
                      aria-label="Clear selection"
                      className="grid size-8 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-ring @max-[640px]/grid:size-9"
                    >
                      <XIcon aria-hidden="true" className="size-4" />
                    </button>
                  </motion.div>
                ) :
                null}
            </AnimatePresence>
          </div>

          {!virtual && pageCount > 1 ?
            (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-fg-muted tabular">
                  {`${(start + 1).toLocaleString()}–${
                    Math.min(start + page.pageSize, filteredCount).toLocaleString()
                  } of ${filteredCount.toLocaleString()}`}
                </span>
                <Pagination
                  className="w-full @min-[520px]/grid:max-w-[336px] @min-[520px]/grid:justify-end"
                  page={page.pageIndex + 1}
                  pageCount={pageCount}
                  onPageChange={onPageChange}
                />
              </div>
            ) :
            null}
        </section>
      </MotionConfig>
    </QueryContext>
  )
}

/** A dark-bar action button for `bulkActions`. */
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
        tone === "danger" ? "text-[#ff9d98]" : "text-white"
      )}
    >
      {children}
    </button>
  )
}
