/**
 * Group paired devices by kind and keep the access state visible.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ArrowUpRightIcon, ChevronRightIcon } from "@envoyos/ui/icons"

import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, humanize, keyOf, state, title } from "../../../lib/records.ts"
import { AccessList } from "../components/AccessList.tsx"
import { DeviceMark } from "../components/DeviceMark.tsx"

/**
 * Open a device to inspect permissions and worker activity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DevicesScreen() {
  const { rows, href } = useScreen()

  return (
    <AccessList
      rows={rows}
      label="Paired devices"
      group={(row) => humanize(String(row.kind))}
      toolbar={
        <a className="focus-ring inline-flex items-center gap-1 hover:text-ink" href={href("machines")}>
          Machines <ArrowUpRightIcon size={14} />
        </a>
      }
    >
      {(row) => (
        <a
          data-record=""
          href={href("devices", keyOf(row))}
          className="focus-ring flex items-center gap-3 px-4 py-4 hover:bg-hover"
        >
          <DeviceMark kind={row.kind} />
          <span className="grid min-w-0 flex-1 items-center gap-3 @min-[640px]:grid-cols-[minmax(0,1fr)_8rem_11rem]">
            <span className="grid gap-1">
              <span className="font-medium text-ink">{title(row)}</span>
              <span className="text-xs text-fg-muted">{humanize(String(row.kind))}</span>
            </span>
            <span className="text-xs">
              <AppLabel app={String(row.app)} />
            </span>
            <span className="grid gap-1 text-xs">
              {state(row) ? <Status row={row} /> : <span className="text-fg-muted">Last used</span>}
              <span className="tabular-nums">{row.lastUse ? display("lastUse", row.lastUse) : "Never used"}</span>
            </span>
          </span>
          <ChevronRightIcon size={15} className="text-icon-muted" />
        </a>
      )}
    </AccessList>
  )
}
