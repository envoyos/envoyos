/**
 * The restore points of one app: copies of its database the owner can go back to.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Managed } from "@envoyos/protocol/Agent"
import type { Point } from "@envoyos/protocol/AppPoints"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { whenPhrase } from "../../../lib/whenPhrase.ts"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import { restoring } from "../model/installation.ts"
import { RestorePointDialog } from "./RestorePointDialog.tsx"

const reasons = { manual: "You made it", update: "Before an update", safety: "Before a restore" }

/**
 * Lists the points of `app`, newest first, with Restore on each. The host pauses the app while it makes one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppPoints({ host, app, requests }: {
  host: typeof HostStatus.Type
  app: typeof Managed.Type
  requests: HostRequests
}) {
  const format = useFormat()
  const [chosen, choose] = useState<typeof Point.Type>()
  if (app.static || app.status !== "active" || !host.points) return null

  const { id, slug, revision } = app
  const { send, last } = requests
  const disabled = requests.disabled || restoring(host, id)
  const points = host.points.filter((point) => point.id === id).toSorted((a, b) => b.at - a.at)

  return (
    <SettingsList
      title={
        <span className="flex items-center gap-1">
          Restore points
          <InfoTip label="About restore points">
            Your server keeps two that you make, two from before updates and one from before a restore. Files are not in
            them. The app stops for a moment while one is made.
          </InfoTip>
        </span>
      }
      actions={
        <Button
          variant="secondary"
          disabled={disabled}
          loading={last?.phase === "running" && last.request.action === "snapshot" && last.request.id === id}
          onClick={() => send({ action: "snapshot", id, slug, revision })}
        >
          Create restore point
        </Button>
      }
    >
      {!points.length && <SettingsRow title={<span className="font-normal text-fg-muted">None yet</span>} />}
      {points.map((point) => (
        <SettingsRow
          key={point.point}
          title={format.when(point.at, Date.now())}
          hint={reasons[point.reason] + ", version " + point.version + ", " + format.bytes(point.bytes)}
        >
          <Button
            variant="ghost"
            disabled={disabled}
            aria-label={"Restore " + whenPhrase(point.at, format)}
            onClick={() => choose(point)}
          >
            Restore
          </Button>
        </SettingsRow>
      ))}
      {chosen && (
        <RestorePointDialog
          host={host}
          choice={{ action: "restore", app, point: chosen }}
          requests={requests}
          close={() => choose(undefined)}
        />
      )}
    </SettingsList>
  )
}
