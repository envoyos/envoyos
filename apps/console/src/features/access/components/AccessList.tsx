/**
 * Group matching access records without changing the server cursor or saved views.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { type ReactNode, useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { type Entry, keyedRows } from "../../../lib/records.ts"

/** @internal */
export function AccessList({ rows, inspector, group, children, toolbar, label }: {
  rows: ReadonlyArray<Entry>
  inspector?: ReactNode
  group?: (row: Entry) => string
  label: string
  children: (row: Entry) => ReactNode
  toolbar: ReactNode
}) {
  const [selection, select] = useState("")

  return (
    <div className="mx-auto h-full max-w-[1040px] pt-3 @min-[720px]:pt-5">
      <ResourceList
        rows={rows}
        inspector={inspector}
        toolbar={toolbar}
        render={(items) => {
          const groups = new Map<string, number>()

          if (group) {
            for (const row of rows) {
              const name = group(row)

              groups.set(name, (groups.get(name) ?? 0) + 1)
            }
          }

          const active = groups.size > 1 && groups.has(selection) ? selection : ""
          const visible = active ? items.filter((row) => group?.(row) === active) : items

          return (
            <section className="mx-3 mt-3 grid gap-3 pb-12 @min-[720px]:mx-[22px]">
              {groups.size > 1 ?
                (
                  <div role="group" aria-label={label} className="flex flex-wrap gap-1">
                    {[["", rows.length] as const, ...groups].map(([name, count]) => (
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
                {keyedRows(visible).map(({ key, row }) => (
                  <li key={key} className="min-w-0 wrap-anywhere">{children(row)}</li>
                ))}
              </ul>
            </section>
          )
        }}
      />
    </div>
  )
}
