/**
 * A list's rows as a table, a board or a timeline, grouped by the chosen column.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { Fragment } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import { caption, type Column, type ColumnFacts } from "../lib/collection.ts"
import { type DisplayRecord, keyedRows, title } from "../lib/displayRecord.ts"
import type { Listing } from "../lib/listing.ts"
import type { Settings } from "./DisplayOptions.tsx"
import { AppLink } from "./RecordLinks.tsx"
import { RecordTimeline } from "./RecordTimeline.tsx"
import { FilterValue } from "./ViewMenu.tsx"

function groupRecords<Row>(
  rows: ReadonlyArray<Row>,
  keyOfRow: (row: Row) => string,
  empty: ReadonlyArray<string> = []
) {
  const groups = new Map<string, Array<Row>>()
  for (const option of empty) groups.set(option, [])
  for (const row of rows) {
    const key = keyOfRow(row)
    const items = groups.get(key)

    if (items) items.push(row)
    else groups.set(key, [row])
  }

  return groups
}

function Property<Row>({ row, column }: { row: Row; column: Column<Row> }) {
  const format = useFormat()
  const value = caption(row, column, format)
  const custom = column.render?.(row, value)

  if (custom !== undefined) return custom
  if (value === "—") return <span>—</span>

  return (
    <span className="inline-flex min-w-0 max-w-48 items-center gap-1.5 truncate align-middle" title={value}>
      <FilterValue field={column} value={value} />
    </span>
  )
}

/**
 * Render rows in the layout, grouping and visible columns that `settings` choose.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordLayouts<Row extends DisplayRecord>(
  { listing, rows, columns, settings }: {
    listing: Listing<Row>
    rows: ReadonlyArray<Row>
    columns: ReadonlyArray<ColumnFacts<Row>>
    settings: Settings
  }
) {
  const { href } = useScreen()
  const { layout, group, hidden } = settings
  const board = layout === "board"
  const timeline = layout === "timeline"
  const titleOf = listing.title ?? title
  const nameOf = listing.name ?? titleOf
  const dimension = columns.find((column) => column.id === group)
  const lane = board
    ? columns.find((column) => column.groupable && column.id === settings.rowGroup && column.id !== group)
    : undefined
  const properties = columns.filter((column) =>
    !hidden.includes(column.id) && column.id !== group &&
    column.id !== lane?.id &&
    !rows.every((row) => column.value(row) === titleOf(row))
  )
  const link = (row: Row) => listing.link?.(row, href)
  const { Label, actions } = listing
  function label(row: Row) {
    const name = nameOf(row)
    const fallback = row.app === titleOf(row)
      ? <AppLabel app={titleOf(row)} />
      : <span className="text-[13px] font-medium" title={name !== titleOf(row) ? titleOf(row) : undefined}>{name}</span>
    return Label ? <Label row={row} timeline={timeline} fallback={fallback} /> : fallback
  }
  const inline = listing.inline || !listing.link
  const summaries = listing.summaries ?? true

  if (timeline && dimension) {
    return (
      <RecordTimeline
        key={group}
        rows={rows}
        field={dimension}
        name={nameOf}
        showApp={!hidden.includes("app")}
        heading={(row) => (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {inline
                ? label(row)
                : (
                  <a data-record="" className="hover:underline" href={link(row)}>
                    {label(row)}
                    {link(row) && <ChevronRightIcon size={14} className="shrink-0 text-icon" />}
                  </a>
                )}
            </div>
            {actions?.(row)}
          </div>
        )}
        details={(row) =>
          properties.filter((column) => column.value(row) !== "").map((column) => (
            <div key={column.id} className="grid grid-cols-[35%_minmax(0,1fr)] gap-2">
              <dt className="text-fg-muted">{column.label}</dt>
              <dd className="min-w-0 wrap-anywhere [&>*]:max-w-full">
                <Property row={row} column={column} />
              </dd>
            </div>
          ))}
      />
    )
  }

  const groups = groupRecords(
    rows,
    (row) => String(dimension?.value(row) ?? ""),
    board && settings.emptyColumns !== false ? dimension?.options : []
  )

  return (
    <div className={board ? "flex items-stretch gap-2 overflow-x-auto px-2 pb-6" : "px-3 pb-4 @min-[720px]:px-[22px]"}>
      {(board && settings.reverseColumns ? [...groups].reverse() : [...groups]).map(([key, items]) => (
        <section
          key={key}
          className={board
            ? "w-[354px] max-w-[90%] shrink-0 rounded-lg bg-black/[.025] dark:bg-black/15 px-[13px] pb-3"
            : "mb-4 min-w-0"}
        >
          {dimension && (
            <h3 className="flex h-12 items-center gap-2 px-1.5 text-[13px] font-medium tracking-normal">
              {key
                ? dimension.id === "app"
                  ? <AppLink app={key} />
                  : <FilterValue field={dimension} value={key} />
                : "No " + dimension.label.toLowerCase()}
              <span className="text-fg-muted tabular-nums">{items.length}</span>
            </h3>
          )}
          {layout === "table" ?
            (
              <Table layout="stack" className="text-left">
                <TableHeader>
                  <TableRow>
                    <TableHead>{listing.heading ?? "Name"}</TableHead>
                    {properties.map((column) => <TableHead key={column.id}>{column.label}</TableHead>)}
                    {actions && (
                      <TableHead className="sticky right-0 w-10">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keyedRows(items).map(({ row, key }) => (
                    <TableRow key={key} className="relative focus-within:bg-hover">
                      <TableCell className={actions && "@max-lg/table:pr-14"}>
                        {inline ? label(row) : (
                          <a
                            data-record=""
                            className="block min-w-0 max-w-80 truncate font-medium after:absolute after:inset-0"
                            href={link(row)}
                          >
                            {label(row)}
                          </a>
                        )}
                      </TableCell>
                      {properties.map((column) => (
                        <TableCell label={column.label} className="text-fg-muted" key={column.id}>
                          <div className="flex min-w-0 items-center">
                            <Property row={row} column={column} />
                          </div>
                        </TableCell>
                      ))}
                      {actions && (
                        <TableCell className="sticky right-0 bg-panel whitespace-normal shadow-[-1px_0_var(--color-hairline)] @max-lg/table:absolute @max-lg/table:top-1.5 @max-lg/table:right-1.5 @max-lg/table:shadow-none">
                          {actions(row)}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) :
            (
              <div
                className={board
                  ? "grid gap-2"
                  : "divide-y divide-hairline border-y border-hairline"}
              >
                {(lane ? [...groupRecords(items, (row) => String(lane.value(row)))] : [["", items] as const]).map((
                  [groupName, members]
                ) => (
                  <Fragment key={groupName}>
                    {lane && (
                      <h4 className="flex gap-2 items-center px-1 pt-2 text-xs text-fg-muted">
                        {lane.id === "app" && groupName ? <AppLink app={groupName} /> : (
                          <FilterValue
                            field={lane}
                            value={groupName || "No " + lane.label.toLowerCase()}
                          />
                        )}
                        {members.length}
                      </h4>
                    )}
                    {keyedRows(members).map(({ row, key }) => (
                      <div
                        key={key}
                        data-surface={board ? "card" : undefined}
                        className={board
                          ? "relative block min-w-0 min-h-[66px] rounded-md bg-panel px-3 py-2.5 tracking-normal text-fg hover:bg-selected"
                          : "relative flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-3 hover:bg-hover"}
                      >
                        <div
                          className="block min-w-0 flex-1 basis-40 truncate font-medium"
                          title={inline ? undefined : titleOf(row)}
                        >
                          {inline
                            ? label(row)
                            : (
                              <a data-record="" href={link(row)} className="after:absolute after:inset-0">
                                {label(row)}
                              </a>
                            )}
                        </div>
                        {board && summaries && typeof row.summary === "string" && (
                          <p className="mt-1 line-clamp-2 text-xs text-fg-muted">{row.summary}</p>
                        )}
                        <span
                          className={"flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted " +
                            (board ? "mt-3" : "")}
                        >
                          {properties.filter((column) => column.value(row) !== "").map((column) => (
                            <Property key={column.id} column={column} row={row} />
                          ))}
                          {actions && (
                            <span className="ml-auto text-[13px] text-fg">
                              {actions(row)}
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </Fragment>
                ))}
                {!items.length && (
                  <p className="rounded-lg border border-dashed border-hairline py-5 text-center text-xs text-fg-muted">
                    No items
                  </p>
                )}
              </div>
            )}
        </section>
      ))}
    </div>
  )
}
