/**
 * Used, reserved and retained bytes for each application.
 * @stability unstable
 * @since 0.0.1
 */
import type { StorageAllocation } from "@envoyos/api/Dashboard"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { IllustrationStorage } from "@envoyos/ui/illustrations/workspace"

import { EmptyState } from "../../../components/EmptyState.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Totals for the shown allocations, then one capacity bar per application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageAllocations({ allocations }: { allocations: ReadonlyArray<typeof StorageAllocation.Type> }) {
  const format = useFormat()
  const { href } = useScreen()
  if (!allocations.length) {
    return (
      <EmptyState
        illustration={<IllustrationStorage />}
        title="No storage in use yet"
        body="Apps get storage when you install them."
        action={{ label: "Add an app", href: href("applications") }}
      />
    )
  }

  const total = (field: "bytes" | "reserved" | "retained" | "objects") =>
    allocations.reduce((value, row) => value + row[field], 0)
  const sorted = [...allocations].sort((a, b) => b.bytes - a.bytes || a.app.localeCompare(b.app))

  return (
    <>
      <StatGrid
        items={[
          { name: "Used", value: format.bytes(total("bytes")) },
          { name: "Reserved", value: format.bytes(total("reserved")) },
          { name: "Retained", value: format.bytes(total("retained")) },
          { name: "Objects", value: total("objects") }
        ]}
      />
      <section className="mx-3 @min-[720px]:mx-[22px] mb-5">
        <h2 className="font-medium mt-2">Capacity by application</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 mb-3 text-xs text-fg-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-accent-solid" />Used
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-teal-500" />Reserved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-selected" />Available
          </span>
        </div>
        <div className="rounded-lg border border-hairline divide-y divide-hairline overflow-hidden">
          {sorted.map((row) => {
            const { bytes: used, reserved, limit } = row
            const percent = (value: number) => limit ? Math.min(100, 100 * value / limit) : 0

            return (
              <a
                key={row.id}
                href={href("storage", row.id)}
                className="grid grid-cols-[minmax(0,1fr)_auto] @min-[650px]:grid-cols-[minmax(125px,1fr)_minmax(230px,2.5fr)_minmax(105px,1fr)_auto] gap-x-6 gap-y-2 p-4 items-center focus-ring transition-colors duration-150 hover:bg-hover"
              >
                <div className="min-w-0 truncate font-medium">
                  <AppLabel app={row.app} />
                  <p className="mt-1 text-xs text-fg-muted font-normal">{format.number(row.objects)} objects</p>
                  {row.principals.map((person) => (
                    <p key={person.principal} className="mt-1 text-xs text-fg-muted font-normal whitespace-normal">
                      <span className="block font-medium wrap-anywhere">{person.principal}</span>
                      {format.bytes(person.used)} used, {format.bytes(person.reserved)} reserved
                    </p>
                  ))}
                </div>
                <div className="col-span-2 row-start-2 @min-[650px]:col-span-1 @min-[650px]:row-start-auto">
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-2 text-xs tabular-nums">
                    <span>
                      {format.bytes(used + reserved)}{" "}
                      {limit > 0 && <span className="text-fg-muted">of {format.bytes(limit)}</span>}
                    </span>
                    <span className={limit && percent(used + reserved) >= 90 ? "text-warning-fg" : "text-fg-muted"}>
                      {limit ? Math.round(percent(used + reserved)) + "%" : "No allocation"}
                    </span>
                  </div>
                  <div className="flex h-2 rounded-sm overflow-hidden bg-selected" aria-hidden="true">
                    <span className="bg-accent-solid" style={{ width: percent(used) + "%" }} />
                    <span className="bg-teal-500" style={{ width: percent(reserved) + "%" }} />
                  </div>
                </div>
                <div className="hidden @min-[650px]:grid gap-1 text-right text-xs text-fg-muted tabular-nums">
                  <span>{format.bytes(reserved)} reserved</span>
                  <span>{format.bytes(row.retained)} retained</span>
                </div>
                <ChevronRightIcon className="text-icon-muted" size={14} />
              </a>
            )
          })}
        </div>
      </section>
    </>
  )
}
