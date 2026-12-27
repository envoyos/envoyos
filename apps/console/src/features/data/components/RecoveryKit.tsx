/**
 * Create, download and verify the recovery kit. The passphrase stays in this browser.
 * @stability unstable
 * @since 0.0.1
 */
import { downloadWindow } from "@envoyos/protocol/RecoveryKit"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useRouteContext } from "@tanstack/react-router"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { confirmRecent } from "../../../atoms/confirm.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { hostPickupMillis, hostStatusAtom } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { kitRequest } from "../atoms/kit.ts"
import { KitDialog } from "./KitDialog.tsx"

/**
 * Create a recovery kit, download it once, and verify a saved copy.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecoveryKit() {
  const { origin } = useRouteContext({ from: "__root__" })
  const format = useFormat()
  const result = useAtomValue(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const request = useWrite(kitRequest)
  const recent = useWrite(confirmRecent)
  const [mode, show] = useState<"create" | "verify">()
  const [pending, wait] = useState<{ readonly id: string; readonly checkedAt: number }>()
  // The server marks a kit claimed on the next host read; hide the link at once after the click.
  const [clicked, click] = useState<string>()
  const receipt = pending && host?.history.find((item) => item.id === pending.id)
  const latest = host?.history.find((item) => item.action === "kit" || item.action === "confirmKit")
  const claimed = latest?.action === "kit" && (latest.claimed || latest.id === clicked)
  const ready = !!host && latest?.action === "kit" && latest.phase === "complete" && !claimed &&
    host.checkedAt - latest.at < downloadWindow
  const running = !!pending && (!receipt || receipt.phase === "running")
  // The server clock bounds the wait, so a host that never records the request releases the controls.
  const waiting = running && !!host && host.checkedAt - pending.checkedAt < hostPickupMillis
  const stalled = running && !waiting
  const busy = request.pending || waiting || host?.history[0]?.phase === "running"

  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading recovery kit">
        <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
          <h3 className="font-medium">Recovery kit</h3>
          <p>
            Keep the kit away from this host and store its passphrase separately. Keep previous kits with their matching
            backups.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled variant="secondary">Create kit</Button>
            <Button disabled variant="secondary">Verify saved kit</Button>
          </div>
        </section>
      </Skeleton>
    )
  }
  if (!host?.kit) return null

  const disabled = busy || result._tag === "Failure" || host.offline
  const checkedAt = host.checkedAt

  return (
    <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
      <h3 className="font-medium">Recovery kit</h3>
      <p className="text-fg-muted">
        {host.kit.required ? "Save a new kit for this configuration." : "Kit saved for this configuration."}{" "}
        {host.kit.savedAt > 0 && "Last saved " + format.when(host.kit.savedAt, Date.now()) + "."}{" "}
        Keep the kit away from this host and store its passphrase separately. Keep previous kits with their matching
        backups.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => show("create")}
        >
          Create kit
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => show("verify")}
        >
          Verify saved kit
        </Button>
        {ready && !disabled && (
          <a
            className="underline"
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
            Download once within 10 minutes
          </a>
        )}
      </div>
      {recent.message() && <p role="alert">{recent.message()}</p>}
      {waiting && <HostRequestPolling />}
      {waiting && <p role="status">Waiting for the host…</p>}
      {stalled && <p role="alert">Still waiting for the host. Check its activity before trying again.</p>}
      {claimed && latest && host.checkedAt - latest.at < downloadWindow && (
        <p>Choose Verify saved kit to check the downloaded file.</p>
      )}
      {!waiting && receipt?.phase === "failed" && <p role="alert">{receipt.message}</p>}
      {receipt?.phase === "complete" && receipt.action === "confirmKit" && <p role="status">Saved kit verified.</p>}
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
    </section>
  )
}
