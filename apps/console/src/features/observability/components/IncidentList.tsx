/**
 * The alert queue contains active incidents outside their silence window.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, BellOffIcon, ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, humanize, keyOf, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"

function response(row: Entry, now: number) {
  if (row.resolved) return "Resolved"
  if (Number(row.silencedUntil) > now) return "Silenced"
  return row.acknowledged ? "Acknowledged" : "Needs review"
}

/** @internal */
export function IncidentList() {
  const { rows, view, href } = useScreen()
  const alerts = view.page === "alerts"
  const [filter, setFilter] = useState("All")
  const now = Date.now()
  const states = ["All", "Needs review", "Acknowledged", ...alerts ? [] : ["Silenced", "Resolved"]]
  const select = (name: string) => name === "All" ? rows : rows.filter((row) => response(row, now) === name)

  return (
    <ResourceList
      rows={select(filter)}
      header={
        <div className="mx-3 mt-4 mb-2 grid gap-3 @min-[720px]:mx-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{alerts ? "Active alerts" : "Incident history"}</h2>
            <a
              href={href(alerts ? "incidents" : "alerts")}
              className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
            >
              {alerts ? "View incident history" : "View active alerts"} <ArrowUpRightIcon size={14} />
            </a>
          </div>
          <div role="group" aria-label="Response status" className="flex flex-wrap gap-1 border-b border-hairline pb-3">
            {states.map((name) => (
              <Button
                key={name}
                size="sm"
                variant={filter === name ? "secondary" : "ghost"}
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
              >
                {name} <span className="text-fg-muted tabular-nums">{select(name).length}</span>
              </Button>
            ))}
          </div>
        </div>
      }
      render={(items) => (
        <ul className="mx-3 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline @min-[720px]:mx-[22px]">
          {items.map((row) => {
            const state = response(row, now)
            const name = title(row)
            return (
              <li key={keyOf(row)} className="flex items-center gap-2 px-3 py-3 hover:bg-hover focus-within:bg-hover">
                <a
                  data-record=""
                  href={href(view.page, keyOf(row))}
                  className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 items-center @min-[740px]:grid-cols-[7rem_minmax(0,1fr)_9rem_10rem]"
                >
                  <span className="text-xs">
                    <StatusValue name={humanize(String(row.severity))} />
                  </span>
                  <div className="min-w-0 @max-[740px]:col-span-2 @max-[740px]:row-start-2">
                    <h3 className="font-medium wrap-anywhere" title={name}>
                      {name.includes(" ") ? name : humanize(name)}
                    </h3>
                    <p className="mt-1 text-xs text-fg-muted">Started {display("at", row.started)}</p>
                  </div>
                  <span className="min-w-0 truncate text-xs text-fg-muted">
                    <AppLabel app={String(row.app ?? "system")} />
                  </span>
                  <span className="text-xs text-fg-muted @max-[740px]:row-start-1 @max-[740px]:col-start-2">
                    {state === "Silenced"
                      ? (
                        <span className="flex items-center gap-1" title={String(display("at", row.silencedUntil))}>
                          <BellOffIcon size={14} />Silenced
                        </span>
                      )
                      : <StatusValue name={state} />}
                  </span>
                </a>
                {row.resolved ? <ChevronRightIcon size={16} className="mx-1 text-icon" /> : <RowActions row={row} />}
              </li>
            )
          })}
        </ul>
      )}
    />
  )
}
