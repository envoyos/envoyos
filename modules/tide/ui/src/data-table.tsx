import {
  type ChangeEvent,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react"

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

import { ArrowUpIcon, Columns3Icon, SearchIcon, XIcon } from "lucide-react"
import { AnimatePresence, motion, MotionConfig } from "motion/react"
import { TextMorph } from "torph/react"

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

function SelectAll<TData extends RowData>({
  table
}: HeaderContext<DataTableFeatures, TData, unknown>) {
  const all = table.getIsAllRowsSelected()
  const some = table.getIsSomeRowsSelected()
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => table.toggleAllRowsSelected(checked === true),
    [table]
  )
  return (
    <Checkbox
      aria-label="Select all rows"
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={toggle}
    />
  )
}

function SelectRow<TData extends RowData>({ row }: CellContext<DataTableFeatures, TData, unknown>) {
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => row.toggleSelected(checked === true),
    [row]
  )
  return (
    <Checkbox
      aria-label="Select row"
      checked={row.getIsSelected()}
      onCheckedChange={toggle}
      disabled={!row.getCanSelect()}
    />
  )
}

function selectionColumn<TData extends RowData>() {
  return dataTableColumns<TData>().display({
    id: "select",
    header: SelectAll,
    cell: SelectRow,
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
      className="group/sort -mx-1.5 inline-flex h-7 items-center gap-1 rounded-sm px-1.5 transition-colors hover:text-ink focus-ring"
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
  return typeof column.columnDef.header === "string" ? column.columnDef.header : column.id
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
    "w-12 pr-0 max-sm:absolute max-sm:top-3 max-sm:left-4 max-sm:flex max-sm:h-7 max-sm:w-auto max-sm:items-center max-sm:p-0",
  // The title column takes the width the others leave and truncates, down to a readable minimum, so
  // the table fits its card where it can and scrolls sideways only when it must.
  title:
    "sm:w-full sm:max-w-0 sm:min-w-[180px] sm:overflow-hidden sm:text-ellipsis max-sm:block max-sm:min-h-7 max-sm:min-w-0 max-sm:truncate max-sm:leading-7 max-sm:font-medium",
  field:
    "max-sm:flex max-sm:min-h-7 max-sm:items-center max-sm:justify-between max-sm:gap-4 max-sm:before:shrink-0 max-sm:before:text-[13px] max-sm:before:text-fg-muted max-sm:before:content-[attr(data-label)]"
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
    <td data-label={label} className={className}>
      {children}
    </td>
  )
}

const ROW =
  "max-sm:relative max-sm:flex max-sm:flex-col max-sm:gap-0.5 max-sm:px-4 max-sm:py-3 max-sm:[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
/** Room on the left of a phone card for the pinned checkbox. */
const SELECTABLE_ROW = "max-sm:pl-13"

const CELL =
  "h-14 px-3 whitespace-nowrap sm:first:pl-4 sm:last:pr-4 text-fg [tr+tr>&]:shadow-[inset_0_1px_0_var(--color-hairline)] max-sm:h-auto max-sm:px-0 max-sm:[tr+tr>&]:shadow-none"

const BAR = {
  initial: { y: 24, opacity: 0, scale: 0.96 },
  animate: { y: 0, opacity: 1, scale: 1 },
  exit: { y: 24, opacity: 0, scale: 0.96 },
  transition: { type: "spring", stiffness: 520, damping: 38 }
} as const

const ROW_HEIGHT = 56
/** A phone card's first guess before it is measured: title plus four label lines. */
const CARD_HEIGHT = 168
const PHONE = "(max-width: 639px)"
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
  /** Adds a checkbox column and the bulk-action bar. */
  readonly selectable?: boolean
  /** Renders in the floating bar while rows are selected. */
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
}

/**
 * Sorting, debounced search, column visibility, selection, pagination or virtual scroll. Keys work while
 * the table has focus or the pointer: / search, j and k move, x selects, Escape clears.
 */
export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  label,
  searchPlaceholder = "Search",
  searchable = true,
  selectable = false,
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
    () => (selectable ? [selectionColumn<TData>(), ...columns] : columns),
    [columns, selectable]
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
    onSortingChange: preferences
      ? (next) => preferences.sort(typeof next === "function" ? next(sorting) : next)
      : setSorting,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: preferences ?
      (next) => {
        const visibility = typeof next === "function" ? next(columnVisibility) : next
        preferences.hide(Object.keys(visibility).filter((id) => visibility[id] === false))
      } :
      setColumnVisibility,
    onPaginationChange: setPage,
    globalFilterFn: "includesString",
    enableRowSelection: selectable
  })

  const visibleRows = table.getRowModel().rows
  const filteredCount = table.getFilteredRowModel().rows.length
  const selected = table.getSelectedRowModel().rows

  // TanStack Virtual returns fresh functions each render by design; the table reads them per render.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: virtual ? visibleRows.length : 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => (matchMedia(PHONE).matches ? CARD_HEIGHT : ROW_HEIGHT),
    overscan: 8
  })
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
    (step: number) => {
      setFocused((current) => {
        const next = Math.min(Math.max(current + step, 0), visibleRows.length - 1)
        reveal(next)
        return next
      })
    },
    [reveal, visibleRows.length]
  )

  // Every table on a page registers these; only the one under the pointer or focus is enabled.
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
  useHotkey(
    "Escape",
    () => {
      if (query) {
        setQuery("")
        return
      }
      table.resetRowSelection()
      setFocused(-1)
    },
    { enabled: active, ignoreInputs: false, conflictBehavior: "allow" }
  )

  const onQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value)
    setFocused(-1)
  }, [])
  const clearQuery = useCallback(() => {
    setQuery("")
    search.current?.focus()
  }, [])
  const clearSelection = useCallback(() => table.resetRowSelection(), [table])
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
    const enter = () => setActive(true)
    const leave = (event: Event) => {
      if (event instanceof FocusEvent && element.contains(event.relatedTarget as Node | null)) {
        return
      }
      if (event.type === "focusout" && element.matches(":hover")) {
        return
      }
      if (event.type === "pointerleave" && element.contains(document.activeElement)) {
        return
      }
      setActive(false)
    }
    element.addEventListener("focusin", enter)
    element.addEventListener("pointerenter", enter)
    element.addEventListener("focusout", leave)
    element.addEventListener("pointerleave", leave)
    return () => {
      element.removeEventListener("focusin", enter)
      element.removeEventListener("pointerenter", enter)
      element.removeEventListener("focusout", leave)
      element.removeEventListener("pointerleave", leave)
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
          className={cn("relative flex w-full flex-col gap-3", className)}
        >
          {!searchable && toolbar === undefined && hideable.length === 0 ?
            null :
            (
              <div className="flex flex-wrap items-center gap-2">
                {searchable ?
                  (
                    <>
                      <label className="flex h-10 min-w-0 basis-full items-center gap-2 rounded-md bg-field px-3 sm:flex-1 transition-[background-color,box-shadow] duration-150 focus-within:bg-bg focus-within:shadow-[inset_0_0_0_1px_var(--color-hairline),0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-accent)] sm:max-w-[320px]">
                        {debouncer.state.isPending ?
                          <Spinner size={16} className="text-icon" /> :
                          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />}
                        <input
                          ref={search}
                          value={query}
                          onChange={onQuery}
                          placeholder={searchPlaceholder}
                          aria-label={searchPlaceholder}
                          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-faint"
                        />
                        {query ?
                          (
                            <button
                              type="button"
                              onClick={clearQuery}
                              aria-label="Clear search"
                              className="grid size-6 place-items-center rounded-full text-icon transition-colors hover:bg-field-2 hover:text-ink focus-ring"
                            >
                              <XIcon aria-hidden="true" className="size-3.5" />
                            </button>
                          ) :
                          (
                            <Kbd size="sm" variant="soft">
                              /
                            </Kbd>
                          )}
                      </label>
                      <span className="px-1 text-sm text-fg-muted tabular">
                        <TextMorph>
                          {`${filteredCount.toLocaleString()} ${filteredCount === 1 ? "row" : "rows"}`}
                        </TextMorph>
                      </span>
                    </>
                  ) :
                  null}
                <div className="ml-auto flex items-center gap-2">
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

          <div className="relative overflow-hidden rounded-xl bg-bg shadow-card">
            <div
              ref={scroller}
              data-overflow-start={edges.start || undefined}
              data-overflow-end={edges.end || undefined}
              style={scrollStyle}
              className={cn(
                "overflow-x-auto overscroll-contain transition-[padding] duration-300 ease-snappy",
                "data-overflow-start:[--fade-l:32px] data-overflow-end:[--fade-r:32px] [mask-image:linear-gradient(to_right,transparent,#000_var(--fade-l,0px),#000_calc(100%-var(--fade-r,0px)),transparent)]",
                virtual && "overflow-y-auto",
                selectable && selected.length > 0 && "pb-16"
              )}
            >
              {/* Phones stack each row into a card: the same table, laid out as blocks. */}
              <table className="w-full border-separate border-spacing-0 text-left text-[15px] max-sm:block sm:min-w-[640px]">
                <thead className="sticky top-0 z-10 max-sm:block max-sm:bg-bg-2/90 max-sm:shadow-[inset_0_-1px_0_var(--color-border)] max-sm:backdrop-blur-md">
                  {table.getHeaderGroups().map((group) => (
                    <tr
                      key={group.id}
                      className="max-sm:flex max-sm:h-11 max-sm:items-center max-sm:gap-x-3 max-sm:overflow-x-auto max-sm:px-4 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)] max-sm:[scrollbar-width:none]"
                    >
                      {group.headers.map((header) => {
                        const sorted = header.column.getIsSorted()
                        return (
                          <th
                            key={header.id}
                            scope="col"
                            aria-sort={sorted === "asc"
                              ? "ascending"
                              : sorted === "desc"
                              ? "descending"
                              : undefined}
                            className={cn(
                              "h-10 bg-bg-2/90 px-3 text-[11px] sm:first:pl-4 sm:last:pr-4 font-semibold tracking-[0.06em] whitespace-nowrap text-fg-subtle uppercase shadow-[inset_0_-1px_0_var(--color-border)] backdrop-blur-md",
                              // On phones the header row is a sort bar: the select-all box, then the sortable columns.
                              "max-sm:flex max-sm:h-8 max-sm:shrink-0 max-sm:items-center max-sm:bg-transparent max-sm:px-0 max-sm:shadow-none max-sm:backdrop-blur-none",
                              header.column.id === "select" && "w-12 pr-0 max-sm:w-auto max-sm:pr-1",
                              header.column.id !== "select" && !header.column.getCanSort() && "max-sm:hidden"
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
                <tbody className="max-sm:block">
                  {loading ?
                    (
                      SKELETON_WIDTHS.map((width, index) => (
                        <tr key={width + String(index)} className={cn(ROW, selectable && SELECTABLE_ROW)}>
                          {table.getVisibleLeafColumns().map((column) => {
                            const role = cellRole(column.id, titleId)
                            return (
                              <td
                                key={column.id}
                                data-label={role === "field" ? columnLabel(column) : undefined}
                                className={cn(
                                  CELL,
                                  CELL_ROLE[role],
                                  role === "title" && "max-sm:flex max-sm:items-center"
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
                            ref={virtual ? virtualizer.measureElement : undefined}
                            data-index={index}
                            data-row-index={index}
                            data-selected={row.getIsSelected() || undefined}
                            data-focused={index === focused || undefined}
                            className={cn(
                              ROW,
                              selectable && SELECTABLE_ROW,
                              "group/row transition-colors duration-100 hover:bg-hover data-focused:bg-hover data-selected:bg-accent-50 data-selected:hover:bg-accent-100/70"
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
                                      "relative before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-accent before:opacity-0 before:transition-opacity group-data-focused/row:before:opacity-100 max-sm:before:hidden"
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
                      className="grid size-8 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-ring max-sm:size-9"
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
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-[background-color,scale] duration-150 hover:bg-white/10 active:scale-95 focus-ring [&_svg]:size-4",
        // Phones fit only the icons in the bar. Zero-size text stays in the accessible name, which
        // `sr-only` can't do for a bare text child.
        "max-sm:size-9 max-sm:justify-center max-sm:gap-0 max-sm:px-0 max-sm:text-[0px]",
        tone === "danger" ? "text-[#ff9d98]" : "text-white"
      )}
    >
      {children}
    </button>
  )
}
