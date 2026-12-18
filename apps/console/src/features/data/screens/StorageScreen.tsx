/**
 * Per-installation quota and physical retention.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Outlet } from "@tanstack/react-router"
import { Schema } from "effect"
import { Inspector } from "../../../components/Inspector.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { keyOf } from "../../../lib/records.ts"

import { FileLocation } from "./FileLocation.tsx"

const principals = Schema.Array(Schema.Struct({ principal: Schema.String, used: Schema.Int, reserved: Schema.Int }))

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageScreen() {
  const screen = useScreen()
  const { rows, selected, href } = screen
  if (selected) {
    return (
      <Inspector key={screen.view.id} fullPage {...screen} row={selected}>
        <Outlet />
      </Inspector>
    )
  }
  const placement = !screen.operator.preview && <FileLocation />
  if (!rows.length) {
    return (
      <>
        {placement}
        <p role="status" className="p-5 text-fg-muted">No storage allocations yet.</p>
      </>
    )
  }
  const total = (field: string) => rows.reduce((value, row) => value + Number(row[field] ?? 0), 0)
  return (
    <>
      {placement}
      <StatGrid
        items={[
          { name: "Used", value: bytes(total("bytes")) },
          { name: "Reserved", value: bytes(total("reserved")) },
          { name: "Retained", value: bytes(total("retained")) },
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
          {rows.map((row) => {
            const used = Number(row.bytes)
            const reserved = Number(row.reserved ?? 0)
            const limit = Number(row.limit ?? 0)
            const percent = (value: number) => limit ? Math.min(100, 100 * value / limit) : 0
            return (
              <a
                key={keyOf(row)}
                href={href("storage", keyOf(row))}
                className="grid grid-cols-[minmax(0,1fr)_auto] @min-[650px]:grid-cols-[minmax(125px,1fr)_minmax(230px,2.5fr)_minmax(105px,1fr)_auto] gap-x-6 gap-y-2 p-4 items-center focus-ring transition-colors duration-150 hover:bg-hover"
              >
                <div className="min-w-0 truncate font-medium">
                  <AppLabel app={String(row.app)} />
                  <p className="mt-1 text-xs text-fg-muted font-normal">
                    {Number(row.objects).toLocaleString()} objects
                  </p>
                  {Schema.is(principals)(row.principals) &&
                    row.principals.map((person) => (
                      <p key={person.principal} className="mt-1 text-xs text-fg-muted font-normal whitespace-normal">
                        <span className="block font-medium wrap-anywhere">{person.principal}</span>
                        {bytes(person.used)} used, {bytes(person.reserved)} reserved
                      </p>
                    ))}
                </div>
                <div className="col-span-2 row-start-2 @min-[650px]:col-span-1 @min-[650px]:row-start-auto">
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-2 text-xs tabular-nums">
                    <span>
                      {bytes(used + reserved)} {limit > 0 && <span className="text-fg-muted">of {bytes(limit)}</span>}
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
                  <span>{bytes(reserved)} reserved</span>
                  <span>{bytes(Number(row.retained ?? 0))} retained</span>
                </div>
                <ChevronRightIcon className="text-icon-muted" size={14} />
              </a>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-fg-muted">
          Pending uploads reserve space. Files awaiting deletion don’t count toward the limit.
        </p>
      </section>
    </>
  )
}
