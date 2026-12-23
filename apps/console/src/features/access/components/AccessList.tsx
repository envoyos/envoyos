/**
 * Group matching access records without changing the server cursor or saved views.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { type ReactNode, useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import type { Listing, RecordView } from "../../../lib/listing.ts"
import { groupCounts } from "../model/accessGroups.ts"

/**
 * A list of access records, optionally grouped, with an inspector for the selected record.
 * @internal
 */
export function AccessList<Row extends DisplayRecord & { readonly id: string }>(
  { listing, record, rows, next, selected, inspector, group, children, toolbar, header, label }: {
    listing: Listing<Row>
    record?: RecordView<Row> | undefined
    rows: ReadonlyArray<Row>
    next: string | null
    selected?: Row | undefined
    inspector?: ReactNode
    group?: (row: Row) => string
    label: string
    children: (row: Row) => ReactNode
    toolbar: ReactNode
    header?: ReactNode
  }
) {
  const [selection, select] = useState("")

  return (
    <div className="mx-auto h-full max-w-[1040px] pt-3 @min-[720px]:pt-5">
      <ResourceList
        listing={listing}
        record={record}
        rows={rows}
        next={next}
        selected={selected}
        inspector={inspector}
        toolbar={toolbar}
        header={header}
        render={(matches) => {
          const groups = group ? groupCounts(matches, group) : []
          const active = groups.length > 2 && groups.some(([name]) => name === selection) ? selection : ""
          const visible = active ? matches.filter((row) => group?.(row) === active) : matches

          return (
            <section className="mx-3 mt-3 grid gap-3 pb-12 @min-[720px]:mx-[22px]">
              {groups.length > 2 ?
                (
                  <div role="group" aria-label={label} className="flex flex-wrap gap-1">
                    {groups.map(([name, count]) => (
                      <Button
                        key={name}
                        variant={active === name ? "secondary" : "ghost"}
                        size="sm"
                        aria-pressed={active === name}
                        onClick={() => select(name)}
                      >
                        {name || "All"} <span className="tabular-nums text-fg-muted">{count}</span>
                      </Button>
                    ))}
                  </div>
                ) :
                <h2 className="font-medium text-ink">{label}</h2>}
              {visible.length === 0 && (
                <p role="status" className="py-5 text-center text-fg-muted">
                  No matches in this group. <Button variant="link" onClick={() => select("")}>Show all matches</Button>
                </p>
              )}
              <ul className="empty:hidden divide-y divide-hairline rounded-xl border border-hairline">
                {visible.map((row) => <li key={row.id} className="min-w-0 wrap-anywhere">{children(row)}</li>)}
              </ul>
            </section>
          )
        }}
      />
    </div>
  )
}
