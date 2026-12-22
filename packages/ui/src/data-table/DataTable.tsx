/**
 * The DataTable: sorting, debounced search, column visibility, selection, and pagination or virtual
 * scroll, with phone cards below 640px.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"

import { useDebouncedValue } from "@tanstack/react-pacer/debouncer"
import {
  type ColumnVisibilityState,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  type SortingState,
  useTable
} from "@tanstack/react-table"
import { useVirtualizer } from "@tanstack/react-virtual"

import { MotionConfig } from "motion/react"

import { Empty } from "../empty.tsx"
import { useHaptics } from "../haptics.tsx"
import { useUiLabels } from "../labels.tsx"
import { cn } from "../lib/cn.ts"
import { Pagination } from "../pagination.tsx"
import { BulkBar } from "./BulkBar.tsx"
import { BodyCell, CELL, CELL_ROLE, cellRole, ROW, SELECTABLE_ROW, SkeletonRows } from "./cells.tsx"
import {
  columnLabel,
  type DataTableColumns,
  dataTableFeatures,
  type DataTableRow,
  HeaderCell,
  QueryContext,
  selectionColumn
} from "./columns.tsx"
import { useOverflowEdges } from "./overflow.ts"
import { useTableShortcuts } from "./shortcuts.ts"
import { Toolbar } from "./Toolbar.tsx"

const ROW_HEIGHT = 44
/** A phone card's first guess before it is measured: title plus four label lines. */
const CARD_HEIGHT = 168
const CARD_BREAKPOINT = 640

/**
 * The DataTable's data, columns, labels and options.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Selection adds a checkbox column and the bulk-action bar. Each checkbox is named "Select <rowLabel>".
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  label,
  searchPlaceholder,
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
  const labels = useUiLabels()
  const root = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const edges = useOverflowEdges(scroller)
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

  const toggleFocused = useCallback(() => {
    const row = visibleRows[focused]
    if (selectable && row) {
      row.toggleSelected()
      haptic("selection")
    }
  }, [focused, haptic, selectable, visibleRows])
  const clearSearch = useCallback(() => setQuery(""), [])
  const resetSelection = useCallback(() => {
    table.resetRowSelection()
    setFocused(-1)
  }, [table])
  useTableShortcuts({ root, search, searchable, move, toggleFocused, clearSearch, clearSelection: resetSelection })

  const onQuery = useCallback((value: string) => {
    setQuery(value)
    setFocused(-1)
    setPage((current) => ({ ...current, pageIndex: 0 }))
  }, [])
  const clearSelection = useCallback(() => table.resetRowSelection(), [table])
  const onPageChange = useCallback((next: number) => table.setPageIndex(next - 1), [table])
  const onColumnToggle = useCallback(
    (checked: boolean, details: { readonly value: string }) =>
      table.getColumn(details.value)?.toggleVisibility(checked),
    [table]
  )
  const hideable = table.getAllLeafColumns()
    .filter((column) => column.getCanHide())
    .map((column) => ({ id: column.id, label: columnLabel(column), visible: column.getIsVisible() }))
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
              <Toolbar
                search={search}
                searchable={searchable}
                searchPlaceholder={searchPlaceholder}
                query={query}
                onQuery={onQuery}
                pending={debouncer.state.isPending}
                filteredCount={filteredCount}
                toolbar={toolbar}
                hideable={hideable}
                onColumnToggle={onColumnToggle}
              />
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
                      {group.headers.map((header) => <HeaderCell key={header.id} header={header} />)}
                    </tr>
                  ))}
                </thead>
                <tbody role="rowgroup" className="@max-[640px]/grid:block">
                  {loading ?
                    (
                      <SkeletonRows
                        columns={table.getVisibleLeafColumns().map((column) => ({
                          id: column.id,
                          label: columnLabel(column)
                        }))}
                        titleId={titleId}
                        selectable={selectable}
                      />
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
                    title={debounced ? labels.noMatches ?? "No matches" : labels.emptyTable ?? "Nothing here yet"}
                    description={debounced ?
                      labels.nothingMatches?.(debounced) ?? "Nothing matches “" + debounced + "”." :
                      undefined}
                  />
                ) :
                null}
            </div>

            {selectable ?
              <BulkBar selected={selected} actions={bulkActions} onClear={clearSelection} table={root} /> :
              null}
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
