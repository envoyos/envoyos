/**
 * How much the apps store together, which app stores it and where the files are kept.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { otherColor, type StorageUse } from "../model/storageUse.ts"

function Amount({ label, tip, children }: { label: string; tip?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="flex h-5 items-center gap-1 text-xs text-fg-muted">{label}{tip}</dt>
      <dd className="text-[13px] leading-5 font-medium text-fg tabular-nums">{children}</dd>
    </div>
  )
}

/**
 * The total, one bar split by app, then `children` as further rows of the same card.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageOverview({ uses, children }: { uses: ReadonlyArray<StorageUse>; children?: ReactNode }) {
  const format = useFormat()
  const { href } = useScreen()

  const total = (field: "reserved" | "retained" | "objects") =>
    uses.reduce((sum, { allocation }) => sum + allocation[field], 0)
  const used = uses.reduce((sum, use) => sum + use.used, 0)
  const reserved = total("reserved")
  const retained = total("retained")
  const files = total("objects")
  const storing = uses.filter((use) => use.used > 0)
  const named = storing.filter(({ color }) => color !== otherColor)
  const others = storing.filter(({ color }) => color === otherColor)

  return (
    <SettingsList aria-label="Storage used">
      <div className="grid gap-4 px-4 py-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <p className="flex items-baseline gap-2">
            <strong className="text-2xl leading-8 font-medium tracking-tight text-ink tabular-nums">
              {format.bytes(used)}
            </strong>
            <span className="text-[13px] text-fg-muted">
              used by {storing.length} {storing.length === 1 ? "app" : "apps"}
            </span>
          </p>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Amount label="Files">{format.number(files)}</Amount>
            {reserved > 0 && <Amount label="Held for uploads">{format.bytes(reserved)}</Amount>}
            {retained > 0 && (
              <Amount
                label="Deleted"
                tip={
                  <InfoTip label="About deleted files">
                    <p>
                      Deleted files keep their space for a few days, in case you need them back.{" "}
                      <a className="underline" href={href("retention")}>Change how long</a>
                    </p>
                  </InfoTip>
                }
              >
                {format.bytes(retained)}
              </Amount>
            )}
          </dl>
        </div>
        <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-field-2">
          {storing.map(({ allocation, color, used: bytes }) => (
            <span
              key={allocation.id}
              className={"min-w-0.5 " + color}
              style={{ width: 100 * bytes / used + "%" }}
            />
          ))}
        </div>
        {named.length > 0 && (
          <ul aria-label="Largest apps" className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs leading-5">
            {named.map(({ allocation, color, used: bytes }) => (
              <li key={allocation.id} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={"size-2 rounded-full " + color} />
                <span className="text-fg">
                  <AppLabel app={allocation.app} />
                </span>
                <span className="text-fg-muted tabular-nums">{format.bytes(bytes)}</span>
              </li>
            ))}
            {others.length > 0 && (
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className={"size-2 rounded-full " + otherColor} />
                <span className="text-fg">{others.length} more</span>
                <span className="text-fg-muted tabular-nums">
                  {format.bytes(others.reduce((sum, use) => sum + use.used, 0))}
                </span>
              </li>
            )}
          </ul>
        )}
      </div>
      {children}
    </SettingsList>
  )
}
