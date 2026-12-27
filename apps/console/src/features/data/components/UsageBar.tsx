/**
 * How full one app's storage is.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"

import type { StorageUse } from "../model/storageUse.ts"

/**
 * A bar in the app's colour with the percentage beside it. Nearly full storage turns both to the warning colour.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageBar({ use }: { use: StorageUse }) {
  const format = useFormat()
  if (use.ratio === undefined) return null

  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-field-2">
        <span
          className={"block h-full rounded-full " + (use.nearlyFull ? "bg-warning" : use.color)}
          style={{ width: 100 * use.ratio + "%" }}
        />
      </span>
      <span
        className={"w-10 shrink-0 text-right text-xs leading-5 tabular-nums " +
          (use.nearlyFull ? "text-warning-fg" : "text-fg-muted")}
      >
        {format.percent(Math.round(use.ratio * 100) / 100)}
      </span>
    </span>
  )
}
