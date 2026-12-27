/**
 * Lists and tables on the card surface, including an inset grouped list, a sortable table and a stacking layout for narrow containers.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { ArrowUpIcon, ChevronRightIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"

/*
 * Lists and tables sit on the card surface: white with a ring in light, one step above the page with a
 * white ring in dark. `--surface` names that colour for children that ring themselves in it,
 * like a stacked avatar.
 */
const surface = "panel-surface bg-panel shadow-card [--surface:var(--color-panel)]"

/** An outer focus ring would be clipped by the rounded card, so rows draw theirs inside. */
// Forced colours drop the shadow, so `outline-hidden` draws a system outline there instead.
const insetFocus =
  "focus-visible:shadow-[inset_0_0_0_2px_var(--color-accent)] focus-visible:outline-hidden focus-visible:-outline-offset-2"

/**
 * An inset grouped list: a heading, then one card of 56px rows with a title, a value and a chevron, as in a settings
 * screen. Use `ItemGroup` instead when rows carry their own actions or descriptions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GroupedList({
  title,
  level = 3,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & { readonly title?: ReactNode; readonly level?: 2 | 3 | 4 }) {
  const Heading = `h${level}` as const

  return (
    <section {...props} className={cn("flex flex-col gap-3", className)}>
      {title ? <Heading className="px-1 text-base leading-5 font-medium text-fg">{title}</Heading> : null}
      <ul className={cn("m-0 list-none overflow-hidden rounded-xl p-0", surface)}>{children}</ul>
    </section>
  )
}

/**
 * Props for `GroupedListRow`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type GroupedListRowProps = Omit<ComponentProps<"li">, "title"> & {
  readonly title: ReactNode
  readonly media?: ReactNode
  readonly value?: ReactNode
  readonly trailing?: ReactNode
  /** Renders the row as a button with a chevron. */
  readonly onPress?: () => void
}

/**
 * One row of a `GroupedList`: optional media, a title, a value and trailing content. With `onPress` it is a button and shows a chevron.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GroupedListRow({
  title,
  media,
  value,
  trailing,
  onPress,
  className,
  ...props
}: GroupedListRowProps) {
  const inner = (
    <>
      {media ? <span className="flex shrink-0 items-center">{media}</span> : null}
      <span className="min-w-0 flex-1 truncate font-medium text-fg">{title}</span>
      {value ? <span className="max-w-[50%] shrink-0 truncate text-[13px] text-fg-muted tabular">{value}</span> : null}
      {trailing}
      {onPress ?
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-icon" strokeWidth={2} /> :
        null}
    </>
  )
  const row = "flex h-10 pointer-coarse:h-12 w-full items-center gap-3 px-4 text-[13px] text-left"

  return (
    <li {...props} className={cn("[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]", className)}>
      {onPress ?
        (
          <button
            type="button"
            onClick={onPress}
            className={cn(
              row,
              "outline-none transition-colors duration-100 hover:bg-hover active:bg-pressed",
              insetFocus
            )}
          >
            {inner}
          </button>
        ) :
        <div className={row}>{inner}</div>}
    </li>
  )
}

/**
 * How a `Table` behaves in a narrow container: `scroll` or `stack`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TableLayout = "scroll" | "stack"

/**
 * Props for `Table`. Every `table` prop passes through to the table element.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TableProps = ComponentProps<"table"> & {
  /**
   * What a narrow container does: `scroll` keeps the columns and scrolls sideways; `stack` turns each
   * row into a block of label and value lines under 512px (Aave's mobile markets). Give each cell a
   * `label` for its line.
   */
  readonly layout?: TableLayout
  /** Classes for the scrolling card around the table, like `max-h-96` for a header that sticks. */
  readonly containerClassName?: string
}

/*
 * Container queries, so a table in a narrow column stacks too. The selectors reach into the table from
 * the container, which beats the cells' own utilities without `!important`.
 */
const STACK = cn(
  "@max-lg/table:[&_table]:block @max-lg/table:[&_tbody]:block @max-lg/table:[&_thead]:sr-only",
  "@max-lg/table:[&_tbody>tr]:flex @max-lg/table:[&_tbody>tr]:flex-col @max-lg/table:[&_tbody>tr]:py-2.5",
  "@max-lg/table:[&_tbody>tr+tr]:shadow-[inset_0_1px_0_var(--color-hairline)]",
  "@max-lg/table:[&_td]:flex @max-lg/table:[&_td]:h-auto @max-lg/table:[&_td]:min-h-8 @max-lg/table:[&_td]:items-center @max-lg/table:[&_td]:justify-between @max-lg/table:[&_td]:gap-4 @max-lg/table:[&_td]:border-0 @max-lg/table:[&_td]:py-1 @max-lg/table:[&_td]:text-right",
  "@max-lg/table:[&_td]:before:text-[13px] @max-lg/table:[&_td]:before:font-normal @max-lg/table:[&_td]:before:text-fg-subtle @max-lg/table:[&_td]:before:content-[attr(data-label)]",
  "@max-lg/table:[&_td:not([data-label])]:before:hidden @max-lg/table:[&_td:not([data-label])]:justify-start @max-lg/table:[&_td:not([data-label])]:pb-1.5 @max-lg/table:[&_td:not([data-label])]:text-left",
  "@max-lg/table:[&_td:empty]:hidden"
)

/**
 * A table inside a scrolling card. The card responds to its own width, not the viewport's. Every part names its
 * role, because a stacked table changes `display`, which strips the implicit table roles in Safari.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Table({ className, layout = "scroll", containerClassName, ...props }: TableProps) {
  return (
    <div
      data-layout={layout}
      className={cn(
        "@container/table relative w-full overflow-auto overscroll-x-contain rounded-xl",
        surface,
        layout === "stack" && STACK,
        containerClassName
      )}
    >
      <table
        role="table"
        {...props}
        className={cn(
          "w-full caption-bottom border-separate border-spacing-0 text-[13px]",
          className
        )}
      />
    </div>
  )
}

/**
 * Sticks to the top of the card while rows scroll under it; give the card a max height to see it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return (
    <thead
      role="rowgroup"
      {...props}
      className={cn("sticky top-0 z-10 bg-panel", className)}
    />
  )
}

/**
 * The table's body. The last row has no bottom border.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody role="rowgroup" {...props} className={cn("[&>tr:last-child>td]:border-b-0", className)} />
}

/**
 * A body row tints on hover; `data-selected` or `aria-selected` marks it chosen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      role="row"
      {...props}
      className={cn(
        "transition-colors duration-100 in-[tbody]:hover:bg-hover",
        "aria-selected:bg-pressed data-selected:bg-pressed data-[state=selected]:bg-pressed",
        className
      )}
    />
  )
}

/**
 * The sort state of a column, as in `aria-sort`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SortDirection = "ascending" | "descending" | "none"

/**
 * Props for `TableHead`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TableHeadProps = ComponentProps<"th"> & {
  /** Makes the header a sort button; the arrow rotates between directions. */
  readonly sort?: SortDirection
  readonly onSort?: () => void
  /** Right-aligns the column, for numbers. */
  readonly numeric?: boolean
}

/**
 * A column header. With `onSort` its content is a button, and `sort` sets `aria-sort` and the arrow direction.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableHead({ className, sort, onSort, numeric = false, children, ...props }: TableHeadProps) {
  return (
    <th
      role="columnheader"
      scope="col"
      {...props}
      aria-sort={sort}
      className={cn(
        "h-8 border-b border-hairline px-4 text-left align-middle text-xs font-medium whitespace-nowrap text-fg-subtle",
        numeric && "text-right",
        className
      )}
    >
      {onSort ?
        (
          <button
            type="button"
            onClick={onSort}
            className={cn(
              "group/sort -mx-1.5 inline-flex items-center gap-1 rounded-xs px-1.5 py-1 font-medium transition-colors hover:text-fg focus-ring data-[sort=ascending]:text-fg data-[sort=descending]:text-fg",
              // The arrow leads in a numeric column, so the label lines up with the right-aligned numbers.
              numeric && "flex-row-reverse"
            )}
            data-sort={sort ?? "none"}
          >
            {children}
            <ArrowUpIcon
              aria-hidden="true"
              strokeWidth={2.6}
              className="size-3 opacity-0 transition-[rotate,opacity] duration-300 ease-swift group-hover/sort:opacity-50 group-data-[sort=ascending]/sort:opacity-100 group-data-[sort=descending]/sort:rotate-180 group-data-[sort=descending]/sort:opacity-100 motion-reduce:transition-none"
            />
          </button>
        ) :
        children}
    </th>
  )
}

/**
 * Props for `TableCell`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TableCellProps = ComponentProps<"td"> & {
  /** Right-aligns the cell with tabular figures, for numbers. */
  readonly numeric?: boolean
  /** The column's name, shown beside the value when a `stack` table stacks. */
  readonly label?: string
}

/**
 * A body cell. Its `label` is the column name shown beside the value in a stacked table.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableCell({ className, numeric = false, label, ...props }: TableCellProps) {
  return (
    <td
      role="cell"
      {...props}
      data-label={label}
      className={cn(
        "h-10 pointer-coarse:h-12 border-b border-divider px-4 align-middle whitespace-nowrap [&_[data-status]]:text-[length:inherit]",
        numeric && "text-right tabular",
        className
      )}
    />
  )
}

/**
 * Aave's two-line number: the value over a muted line, like an amount over its dollar worth.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableValue({
  children,
  detail,
  className
}: {
  readonly children: ReactNode
  readonly detail?: ReactNode
  readonly className?: string
}) {
  return (
    <span className={cn("inline-flex flex-col leading-5 tabular", className)}>
      <span className="font-medium text-fg">{children}</span>
      {detail ? <span className="text-[13px] leading-[18px] text-fg-muted">{detail}</span> : null}
    </span>
  )
}

/**
 * A caption shown below the table.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TableCaption({ className, ...props }: ComponentProps<"caption">) {
  return <caption {...props} className={cn("px-4 py-3 text-[13px] text-fg-subtle", className)} />
}
