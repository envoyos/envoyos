/**
 * How the server itself is doing, in three quiet rows. The Resources page has the rest.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CpuIcon, HardDriveIcon, ServerIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Status } from "@envoyos/ui/status"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"

const mebibyte = 1024 ** 2

/**
 * The server's state, memory and disk. A server without a host agent reports none of them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServerRows() {
  const { href } = useScreen()
  const format = useFormat()
  const host = Option.getOrUndefined(AsyncResult.value(useAtomValue(hostStatusAtom)))
  if (!host) return null

  const capacity = host.diagnostics?.capacity
  const [problem] = host.inspectionErrors ?? []
  const used = (free: number, all: number) =>
    format.bytes((all - free) * mebibyte) + " of " + format.bytes(all * mebibyte)

  return (
    <SettingsList
      title="Server"
      actions={
        <a className={buttonVariants({ size: "sm", variant: "ghost" })} href={href("infrastructure")}>See details</a>
      }
    >
      <SettingsRow
        className="flex-nowrap"
        icon={<ServerIcon />}
        title="Status"
        hint={host.offline ? "Last seen " + whenPhrase(host.at, format) : problem}
      >
        {host.offline
          ? <Status kind="failed">Not answering</Status>
          : problem
          ? <Status kind="warning">Needs attention</Status>
          : <Status kind="success">Running</Status>}
      </SettingsRow>
      {capacity && (
        <>
          <SettingsRow className="flex-nowrap [&>div:first-child]:basis-20" icon={<CpuIcon />} title="Memory">
            <span className="text-xs whitespace-nowrap text-fg-muted tabular-nums">
              {used(capacity.availableMiB, capacity.memoryMiB)}
            </span>
          </SettingsRow>
          <SettingsRow className="flex-nowrap [&>div:first-child]:basis-20" icon={<HardDriveIcon />} title="Disk">
            <span className="text-xs whitespace-nowrap text-fg-muted tabular-nums">
              {used(capacity.freeDiskMiB, capacity.diskMiB)}
            </span>
          </SettingsRow>
        </>
      )}
    </SettingsList>
  )
}
