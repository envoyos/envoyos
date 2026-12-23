/**
 * Group paired devices by kind, and installed apps' clients by app, and keep the access state visible.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppLabel, appName } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRightIcon, ChevronRightIcon } from "@envoyos/ui/icons"
import { useParams } from "@tanstack/react-router"
import { use } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { devicesAtom } from "../atoms/access.ts"
import { AccessList } from "../components/AccessList.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"
import { DeviceMark } from "../components/DeviceMark.tsx"
import { deviceState } from "../model/access.ts"
import { deviceList, deviceRecord } from "../model/listings.ts"

/**
 * Open a device to inspect permissions and worker activity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DevicesScreen() {
  const format = useFormat()
  const { view, href } = useScreen()
  const { deviceId } = useParams({ strict: false })
  const identities = use(AppIdentities)

  return (
    <QueryState atom={devicesAtom(view.before)} name="devices" pending={<AccessSkeleton />}>
      {(page) => (
        <AccessList
          listing={deviceList}
          record={deviceRecord}
          rows={page.items}
          next={page.next}
          selected={page.items.find(({ id }) => id === deviceId)}
          label="Paired devices"
          group={(row) =>
            row.kind === "app"
              ? "Clients of " + (identities.get(row.app)?.name ?? appName(row.app))
              : humanize(row.kind)}
          header={deviceId && !page.items.some(({ id }) => id === deviceId) && (
            <p role="status" className="px-3 py-2 text-xs text-fg-muted @min-[720px]:px-[22px]">
              This device is not on this page. It may be on an older page, or it may have been removed.{" "}
              <a className="underline" href={href("devices", "", "")}>Go to the latest devices</a>
            </p>
          )}
          toolbar={
            <a className="focus-ring inline-flex items-center gap-1 hover:text-ink" href={href("machines")}>
              Machines <ArrowUpRightIcon size={14} />
            </a>
          }
        >
          {(row) => (
            <a
              data-record=""
              href={href("devices", row.id)}
              className="focus-ring flex items-center gap-3 px-4 py-4 hover:bg-hover"
            >
              <DeviceMark kind={row.kind} />
              <span className="grid min-w-0 flex-1 items-center gap-3 @min-[640px]:grid-cols-[minmax(0,1fr)_8rem_11rem]">
                <span className="grid gap-1">
                  <span className="font-medium text-ink">{row.name}</span>
                  <span className="text-xs text-fg-muted">
                    {row.kind === "app" ? "App client" : humanize(row.kind)}
                  </span>
                </span>
                <span className="text-xs">
                  <AppLabel app={row.app} />
                </span>
                <span className="grid gap-1 text-xs">
                  {deviceState(row, Date.now())
                    ? <StatusValue name={deviceState(row, Date.now())} />
                    : <span className="text-fg-muted">Last used</span>}
                  <span className="tabular-nums">
                    {row.lastUse ? display("lastUse", row.lastUse, format) : "Never used"}
                  </span>
                </span>
              </span>
              <ChevronRightIcon size={15} className="text-icon-muted" />
            </a>
          )}
        </AccessList>
      )}
    </QueryState>
  )
}
