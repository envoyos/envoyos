/**
 * How DataTable rows and cells sit in a desktop table and in a phone card, and the loading rows that hold their place.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { FlexRender, type RowData } from "@tanstack/react-table"
import type { ReactNode } from "react"

import { cn } from "../lib/cn.ts"
import { SkeletonBox } from "../skeleton.tsx"
import { columnLabel, type DataTableRow } from "./columns.tsx"

/**
 * How a cell sits in a phone card: the selection checkbox pinned top left, the first column as the
 * card's title, every other column as a label and value line.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CellRole = "select" | "title" | "field"

/**
 * Picks the `CellRole` for a column: `select` for the selection column, `title` for the title column, else `field`.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function cellRole(columnId: string, titleId: string | undefined): CellRole {
  return columnId === "select" ? "select" : columnId === titleId ? "title" : "field"
}

/**
 * Class names for each `CellRole`, covering both the desktop cell and the phone card line.
 * @internal
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const CELL_ROLE: Record<CellRole, string> = {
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
/**
 * A body `td` that carries the column label in `data-label`, which a phone card shows before the value.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BodyCell({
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

/**
 * Class names that turn a body row into a card below 640px.
 * @internal
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const ROW =
  "@max-[640px]/grid:relative @max-[640px]/grid:flex @max-[640px]/grid:flex-col @max-[640px]/grid:gap-0.5 @max-[640px]/grid:px-4 @max-[640px]/grid:py-3 @max-[640px]/grid:[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"

/**
 * Room on the left of a phone card for the pinned checkbox.
 * @internal
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const SELECTABLE_ROW = "@max-[640px]/grid:pl-13"

/**
 * Class names shared by every body cell: row height, padding and the divider between rows.
 * @internal
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const CELL =
  "h-11 px-3 whitespace-nowrap [&_[data-status]]:text-[length:inherit] @min-[640px]/grid:first:pl-4 @min-[640px]/grid:last:pr-4 text-fg [tr+tr>&]:shadow-[inset_0_1px_0_var(--color-hairline)] @max-[640px]/grid:h-auto @max-[640px]/grid:px-0 @max-[640px]/grid:[tr+tr>&]:shadow-none"

const SKELETON_WIDTHS = ["62%", "48%", "70%", "40%", "56%", "66%"] as const

/**
 * Six placeholder rows shaped like the real ones, while the first page loads.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SkeletonRows({
  columns,
  titleId,
  selectable
}: {
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  readonly titleId: string | undefined
  readonly selectable: boolean
}) {
  return SKELETON_WIDTHS.map((width, index) => (
    <tr key={width + String(index)} role="row" aria-hidden="true" className={cn(ROW, selectable && SELECTABLE_ROW)}>
      {columns.map((column) => {
        const role = cellRole(column.id, titleId)

        return (
          <td
            key={column.id}
            role="cell"
            data-label={role === "field" ? column.label : undefined}
            className={cn(
              CELL,
              CELL_ROLE[role],
              role === "title" && "@max-[640px]/grid:flex @max-[640px]/grid:items-center"
            )}
          >
            <SkeletonBox width={column.id === "select" ? 20 : role === "field" ? 72 : width} height={12} />
          </td>
        )
      })}
    </tr>
  ))
}

/**
 * One body row: a desktop table row or a phone card. The focused row takes the roving tab stop and shows the accent
 * bar on its first cell.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BodyRow<TData extends RowData>({ row, index, position, focused, selectable, titleId, measure }: {
  readonly row: DataTableRow<TData>
  readonly index: number
  /** The row's place among every row the search keeps, counting the header row as 1, for `aria-rowindex`. */
  readonly position: number
  readonly focused: boolean
  readonly selectable: boolean
  readonly titleId: string | undefined
  /** Measures the row's height for virtual scroll. */
  readonly measure: ((element: HTMLTableRowElement | null) => void) | undefined
}) {
  return (
    <tr
      role="row"
      ref={measure}
      aria-rowindex={position}
      data-index={index}
      data-row-index={index}
      data-selected={row.getIsSelected() || undefined}
      data-focused={focused || undefined}
      tabIndex={focused ? 0 : -1}
      className={cn(
        ROW,
        selectable && SELECTABLE_ROW,
        "group/row outline-none focus-visible:outline-hidden focus-visible:-outline-offset-2 transition-colors duration-100 hover:bg-hover data-focused:bg-hover data-selected:bg-accent-50 data-selected:hover:bg-accent-100/70"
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
            <FlexRender cell={cell} />
          </BodyCell>
        )
      })}
    </tr>
  )
}
