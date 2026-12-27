/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import { Identifier } from "@envoyos/ui/identifier"
import { IllustrationSearch } from "@envoyos/ui/illustrations/workspace"
import { SearchField } from "@envoyos/ui/search-field"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { Equal, Option, Schema } from "effect"
import { type ReactNode, useMemo, useState } from "react"

import { useCollectionDisplay } from "../hooks/useCollectionDisplay.ts"
import { useScreen } from "../hooks/useScreen.ts"
import { type Column, type Conditions, describe, empty, matchesRules, orderRows, ruleSet } from "../lib/collection.ts"
import { type DisplayRecord, keyOf, title } from "../lib/displayRecord.ts"
import type { Listing } from "../lib/listing.ts"
import { AiFilter } from "./AiFilter.tsx"
import { FilterBar, FilterButton } from "./CollectionFilters.tsx"
import { DisplayOptions, tableDefaults } from "./DisplayOptions.tsx"
import { EmptyState } from "./EmptyState.tsx"
import { RecordLayouts } from "./RecordLayouts.tsx"

const decodeFilters = Schema.decodeOption(Schema.fromJsonString(ruleSet))

function RecordIdentifier<Row extends DisplayRecord>({ row, link }: { row: Row; link: Listing<Row>["link"] }) {
  const { href } = useScreen()
  return <Identifier value={keyOf(row)} href={link?.(row, href)} />
}

/**
 * Render a page with bounded local filtering and server cursors on supported resources.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Collection<Row extends DisplayRecord>(
  { listing, rows, children, range, clearRange, toolbar, action, search, next, summary, spans = false }: {
    listing: Listing<Row>
    rows: ReadonlyArray<Row>
    toolbar?: ReactNode
    /** The page's main button. It ends the toolbar row, and the empty state offers it while there is nothing to list. */
    action?: ReactNode
    /** A chart above the list that filters it, such as runs by status. */
    summary?: (filters: { conditions: Conditions; change: (next: Conditions) => void }) => ReactNode
    /** The server's cursor for the following page. Without it, the list shows no next page link. */
    next?: string | null | undefined
    search?: { value: string; change: (term: string) => void }
    /** The screen's own rendering of the matching rows, used while the display options are the defaults. */
    children?: ((records: ReadonlyArray<Row>) => ReactNode) | undefined
    range?: readonly [number, number] | undefined
    clearRange?: () => void
    /** The rows are one trace's spans: all of them render through `children`, in their order. */
    spans?: boolean
  }
) {
  const { view, href, name } = useScreen()
  const { page } = view
  const [localTerm, setLocalTerm] = useState("")
  const term = search?.value ?? localTerm
  const setTerm = search?.change ?? setLocalTerm
  const [filter] = useDebouncedValue(term, { wait: 100 })
  const [limit, setLimit] = useState(50)
  const { prefix, savedDisplay, setDisplayState } = useCollectionDisplay(listing.key)
  const [saved, setSaved] = usePreference(prefix + ".filters", "", "json")
  const [conditions, change] = useState<Conditions>(empty)
  // A screen may spread a listing to add its row actions, so the projection depends on the parts it reads.
  const { columns, link, keywords } = listing
  const titleOf = listing.title ?? title
  const nameOf = listing.name ?? titleOf
  const filters = useMemo(() => {
    const text: Column<Row> = {
      id: "text",
      label: "Title & summary",
      value: (row) => [titleOf(row), row.name, row.summary].join(" ").trim()
    }
    const id: Column<Row> = {
      id: "id",
      label: "ID",
      group: false,
      value: keyOf,
      render: (row) => <RecordIdentifier row={row} link={link} />
    }

    return describe(rows, [text, ...columns, id])
  }, [rows, columns, link, titleOf])
  const available = filters.filter((column) => column.id !== "text")
  const base = listing.hidden?.length
    ? { ...tableDefaults, hidden: [...tableDefaults.hidden, ...listing.hidden] }
    : tableDefaults
  const defaults = listing.timeline && available.some((column) => column.id === listing.timeline && column.date)
    ? { ...base, layout: "timeline" as const, group: listing.timeline }
    : base
  const settings = savedDisplay ?? defaults
  const active = settings.group &&
      !available.some((column) =>
        column.id === settings.group && (settings.layout === "timeline" ? column.date : column.groupable)
      )
    ? defaults
    : settings
  const [asking, setAsking] = useState(false)
  const props = {
    openAi: () => setAsking(true),
    columns: filters,
    conditions,
    change,
    saved: Option.getOrElse(decodeFilters(saved), () => empty),
    save: (value: Conditions) => setSaved(value.rules.length ? JSON.stringify(value) : "")
  }
  const order = active.order || (active.layout === "timeline" ? active.group : "")
  const descending = active.order ? active.descending : active.layout === "timeline"
  const records = useMemo(() => {
    const now = new Date()
    const needle = filter.toLowerCase()
    const column = filters.find((item) => item.id === order)
    const key = order === "name" ? titleOf : column && (column.sort ?? column.value)

    return orderRows(
      rows.filter((row) =>
        (!range || Number(row.at) >= range[0] && Number(row.at) < range[1]) &&
        matchesRules(row, conditions, filters, now) &&
        [
          titleOf(row),
          nameOf(row),
          row.name,
          row.app,
          row.id,
          row.trace,
          row.provider,
          row.section,
          row.kind,
          ...(keywords?.(row) ?? []),
          row.target,
          row.resourceId,
          row.operation,
          row.action,
          row.job,
          row.summary,
          row.category
        ].join(" ").toLowerCase().includes(needle)
      ),
      key,
      descending
    )
  }, [rows, range, conditions, filters, filter, order, descending, titleOf, nameOf, keywords])
  const customTable = active.layout === "table" && !active.group && Equal.equals(active.hidden, defaults.hidden)
  const filtered = range || term || conditions.rules.length > 0
  const guidance = !filtered && !view.before ? listing.empty.guidance : undefined
  const Artwork = listing.empty.artwork

  return (
    <>
      {rows.length > 0 && summary?.({ conditions, change })}
      {(toolbar || rows.length > 0 || filtered || saved || savedDisplay) && (
        <div className="flex flex-wrap min-h-11 py-2 items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 text-xs text-fg-muted">
          <SearchField
            className="mr-auto min-w-32 flex-1 max-w-72"
            value={term}
            placeholder={listing.placeholder ?? "Search " + name.toLowerCase()}
            aria-label={"Search " + name}
            onValueChange={setTerm}
          />
          {toolbar}
          <div className="flex items-center gap-1.5">
            <FilterButton {...props} />
            {!spans && (
              <DisplayOptions
                defaults={defaults}
                settings={active}
                columns={available}
                change={(value) => setDisplayState(JSON.stringify(value))}
              />
            )}
          </div>
          {(rows.length > 0 || filtered) && action}
        </div>
      )}
      {asking && <AiFilter columns={filters} close={() => setAsking(false)} change={change} />}
      <FilterBar {...props} />
      {records.length === 0 ?
        (
          <EmptyState
            illustration={filtered ? <IllustrationSearch /> : <Artwork />}
            title={filtered
              ? "No matches"
              : view.before
              ? "No older records"
              : listing.empty.title ?? "No " + name.toLowerCase() + " yet"}
            body={guidance}
            action={guidance && listing.empty.action
              ? { label: listing.empty.action.label, href: href(listing.empty.action.page) }
              : undefined}
            actions={filtered ?
              (
                <Button
                  variant="secondary"
                  onClick={() => {
                    clearRange?.()
                    setTerm("")
                    change(empty)
                  }}
                >
                  Clear filters
                </Button>
              ) :
              view.before ?
              <a href={href(page, "", "")} className="text-xs text-accent hover:underline">Return to latest</a> :
              action}
          />
        ) :
        (
          <>
            {children && (spans || customTable) ?
              children(spans ? records : records.slice(0, limit)) :
              <RecordLayouts listing={listing} rows={records.slice(0, limit)} columns={available} settings={active} />}
            {!spans && records.length > limit
              ? <Button variant="ghost" onClick={() => setLimit(limit + 50)}>Show more</Button>
              : next && (
                <a
                  className="block text-xs py-3 px-[22px] wrap-anywhere text-fg-muted"
                  href={href(page, "", next)}
                >
                  Next page
                </a>
              )}
          </>
        )}
    </>
  )
}
