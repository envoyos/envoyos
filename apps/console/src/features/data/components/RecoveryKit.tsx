/**
 * Create, download and verify the recovery kit. The passphrase stays in this browser.
 * @stability unstable
 * @since 0.0.1
 */
import { downloadWindow } from "@envoyos/protocol/RecoveryKit"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { DownloadIcon, KeyRoundIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { useRouteContext } from "@tanstack/react-router"
import { Exit } from "effect"
import { useState } from "react"

import { confirmRecent } from "../../../atoms/confirm.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { hostPickupMillis } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { kitRequest } from "../atoms/kit.ts"
import type { BackupHost } from "./ArchiveActions.tsx"
import { KitDialog } from "./KitDialog.tsx"

/**
 * The recovery kit row of the Backups card: whether a kit is saved, and its create, one-time download and check.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoveryKit({ host, kit, stale }: {
  host: BackupHost
  kit: NonNullable<BackupHost["kit"]>
  /** The host report could not be refreshed. */
  stale: boolean
}) {
  const { origin } = useRouteContext({ from: "__root__" })
  const format = useFormat()
  const request = useWrite(kitRequest)
  const recent = useWrite(confirmRecent)
  const [mode, show] = useState<"create" | "verify">()
  const [pending, wait] = useState<{ readonly id: string; readonly checkedAt: number }>()
  // The server marks a kit claimed on the next host read; hide the link at once after the click.
  const [clicked, click] = useState<string>()

  const receipt = pending && host.history.find((item) => item.id === pending.id)
  const latest = host.history.find((item) => item.action === "kit" || item.action === "confirmKit")
  const fresh = latest?.action === "kit" && latest.phase === "complete" && host.checkedAt - latest.at < downloadWindow
  const claimed = !!latest && fresh && (latest.claimed || latest.id === clicked)
  const ready = !!latest && fresh && !claimed
  const running = !!pending && (!receipt || receipt.phase === "running")
  // The server clock bounds the wait, so a host that never records the request releases the controls.
  const waiting = running && host.checkedAt - pending.checkedAt < hostPickupMillis
  const stalled = running && !waiting
  const disabled = request.pending || waiting || host.history[0]?.phase === "running" || stale || host.offline
  const checkedAt = host.checkedAt

  const hint = waiting
    ? "Waiting for the host…"
    : ready
    ? "Download it within 10 minutes. The link works once."
    : claimed
    ? "Now verify the file you downloaded."
    : !kit.required
    ? "Saved " + (kit.savedAt > 0 ? whenPhrase(kit.savedAt, format) : "")
    : kit.savedAt > 0
    ? "Your setup changed. Save a new kit."
    : "Not saved. You need it to restore the workspace."

  return (
    <SettingsRow
      icon={<KeyRoundIcon />}
      title={
        <>
          Recovery kit
          <InfoTip label="About the recovery kit">
            <p>
              The kit opens your backups on a new server. Keep it away from this one, and keep its passphrase elsewhere.
            </p>
            <p>Keep older kits too. Each one opens the backups made with it.</p>
          </InfoTip>
        </>
      }
      hint={
        <>
          <span role="status" className={kit.required && !waiting && !ready ? "text-warning-fg" : undefined}>
            {receipt?.phase === "complete" && receipt.action === "confirmKit" ? "Saved kit verified." : hint}
          </span>
          {stalled && (
            <span role="alert" className="block text-warning-fg">
              The host hasn’t answered yet. Wait before you try again.
            </span>
          )}
          {!waiting && receipt?.phase === "failed" && (
            <span role="alert" className="block text-danger-fg">{receipt.message}</span>
          )}
          {recent.message() && <span role="alert" className="block text-danger-fg">{recent.message()}</span>}
        </>
      }
    >
      <Button
        variant={claimed ? "primary" : "ghost"}
        disabled={disabled}
        onClick={() => show("verify")}
      >
        Verify saved kit
      </Button>
      {ready && !disabled ?
        (
          <a
            className={buttonVariants({ variant: "primary" })}
            href={origin + "/system/application-host/kit/" + latest.id}
            onClick={(event) => {
              event.preventDefault()
              const { href } = event.currentTarget
              void recent.submit().then((exit) => {
                if (Exit.isFailure(exit)) return

                click(latest.id)
                location.assign(href)
              })
            }}
          >
            <DownloadIcon />Download kit
          </a>
        ) :
        <Button variant="secondary" disabled={disabled} onClick={() => show("create")}>Create kit</Button>}
      {waiting && <HostRequestPolling />}
      {mode && (
        <KitDialog
          mode={mode}
          disabled={disabled}
          write={request}
          close={() => show(undefined)}
          submit={(input) =>
            request.submit(input).then((exit) => {
              if (Exit.isFailure(exit)) return

              wait({ id: exit.value.id, checkedAt })
              show(undefined)
            })}
        />
      )}
    </SettingsRow>
  )
}
