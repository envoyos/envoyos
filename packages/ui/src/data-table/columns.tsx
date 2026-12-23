/**
 * The DataTable's column model: its table features, column helpers, the selection column, sortable
 * headers and search highlighting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  type CellContext,
  type ColumnDef,
  columnFilteringFeature,
  type ColumnHelper,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  FlexRender,
  globalFilteringFeature,
  type Header,
  type HeaderContext,
  type Row,
  type RowData,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures
} from "@tanstack/react-table"
import { m } from "motion/react"
import { createContext, type ReactNode, use, useCallback } from "react"

import { Checkbox } from "../checkbox.tsx"
import { ArrowUpIcon } from "../icons.tsx"
import { useUiLabels } from "../labels.tsx"
import { cn } from "../lib/cn.ts"
import { KitMotion } from "../lib/lazy-motion.tsx"
import { spring } from "../lib/motion.ts"

/**
 * The TanStack Table features every DataTable uses: sorting, filtering, visibility, selection and pagination.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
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

/**
 * The type of `dataTableFeatures`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DataTableFeatures = typeof dataTableFeatures

/**
 * A row of a DataTable, as `bulkActions` and cells receive it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DataTableRow<TData extends RowData> = Row<DataTableFeatures, TData>

/**
 * What a column's `cell` renderer receives.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DataTableCellContext<TData extends RowData, TValue = unknown> = CellContext<
  DataTableFeatures,
  TData,
  TValue
>
// oxlint-disable-next-line typescript/no-explicit-any -- mirrors ColumnHelper.columns, which mixes value types.
type AnyColumn<T extends RowData> = ColumnDef<DataTableFeatures, T, any>

/**
 * The columns a DataTable takes, as built with `dataTableColumns`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DataTableColumns<TData extends RowData> = ReadonlyArray<AnyColumn<TData>>

/**
 * A column helper typed for the DataTable's features. Build columns with its `accessor` and `display`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function dataTableColumns<TData extends RowData>(): ColumnHelper<DataTableFeatures, TData> {
  return createColumnHelper<DataTableFeatures, TData>()
}

/**
 * The table's debounced search, for `Highlight`.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const QueryContext = createContext("")

/**
 * Bolds the part of `text` that matches the table's search.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * A header of any column in a DataTable, with `unknown` cell values.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AnyHeader<TData extends RowData> = Header<DataTableFeatures, TData, unknown>

// Acts on the current page only, so the owner never selects rows they have not seen. A virtual table's
// page is every filtered row.
function SelectAll<TData extends RowData>({
  table
}: HeaderContext<DataTableFeatures, TData, unknown>) {
  const all = table.getIsAllPageRowsSelected()
  const some = table.getIsSomePageRowsSelected()
  const paginated = table.getPageCount() > 1
  const labels = useUiLabels()
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => table.toggleAllPageRowsSelected(checked === true),
    [table]
  )

  return (
    <Checkbox
      aria-label={paginated
        ? labels.selectPageRows ?? "Select all rows on this page"
        : labels.selectAllRows ?? "Select all rows"}
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={toggle}
    />
  )
}

function SelectRow<TData extends RowData>({
  row,
  label
}: CellContext<DataTableFeatures, TData, unknown> & { readonly label: string }) {
  const labels = useUiLabels()
  const toggle = useCallback(
    (checked: boolean | "indeterminate") => row.toggleSelected(checked === true),
    [row]
  )

  return (
    <Checkbox
      aria-label={labels.selectRow?.(label) ?? "Select " + label}
      checked={row.getIsSelected()}
      onCheckedChange={toggle}
      disabled={!row.getCanSelect()}
    />
  )
}

// Each checkbox is named after its row, so a screen reader hears "Select Alpha", not N times "Select row".
/**
 * Builds the checkbox column. The header selects every row on the current page, and each row checkbox is named from `rowLabel` for screen readers. The column can't be sorted, hidden or searched.
 * @internal
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function selectionColumn<TData extends RowData>(rowLabel: (row: TData) => string) {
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

/**
 * A button around a header's content that toggles its sort. The arrow rotates for descending and hides while unsorted.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SortableHeader<TData extends RowData>({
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
      <KitMotion>
        <m.span
          aria-hidden="true"
          initial={false}
          animate={sorted === "asc" ? ARROW_UP : sorted === "desc" ? ARROW_DOWN : ARROW_IDLE}
          transition={spring.snappy}
          className="grid size-4 place-items-center group-hover/sort:opacity-60!"
        >
          <ArrowUpIcon className="size-3.5" strokeWidth={2.25} />
        </m.span>
      </KitMotion>
    </button>
  )
}

/**
 * A column's name for menus and phone cards: its string header, or its id in words.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function columnLabel<TData extends RowData>(column: AnyHeader<TData>["column"]): string {
  if (typeof column.columnDef.header === "string") return column.columnDef.header

  return column.id.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(
    /^./,
    (letter) => letter.toUpperCase()
  )
}

/**
 * A column's header cell: its sort button when it sorts, and on phones a chip in the sort bar.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HeaderCell<TData extends RowData>({ header }: { readonly header: AnyHeader<TData> }) {
  const sorted = header.column.getIsSorted()

  return (
    <th
      role="columnheader"
      scope="col"
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
      className={cn(
        "h-9 bg-panel/90 px-3 text-xs @min-[640px]/grid:first:pl-4 @min-[640px]/grid:last:pr-4 font-medium tracking-normal whitespace-nowrap text-fg-muted shadow-[inset_0_-1px_0_var(--color-border)] backdrop-blur-md",
        // On phones the header row is a sort bar: the select-all box, then the sortable columns.
        "@max-[640px]/grid:flex @max-[640px]/grid:h-8 @max-[640px]/grid:shrink-0 @max-[640px]/grid:items-center @max-[640px]/grid:bg-transparent @max-[640px]/grid:px-0 @max-[640px]/grid:shadow-none @max-[640px]/grid:backdrop-blur-none",
        header.column.id === "select" && "w-12 pr-0 @max-[640px]/grid:w-auto @max-[640px]/grid:pr-1",
        header.column.id !== "select" && !header.column.getCanSort() && "@max-[640px]/grid:hidden"
      )}
    >
      {header.isPlaceholder ? null : header.column.getCanSort() ?
        (
          <SortableHeader header={header}>
            <FlexRender header={header} />
          </SortableHeader>
        ) :
        <FlexRender header={header} />}
    </th>
  )
}
