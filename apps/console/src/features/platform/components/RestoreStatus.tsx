/**
 * Keep restore progress visible even while the app is missing from the host's inventory.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { restoreActive, type RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"
import { RestorePointDialog } from "./RestorePointDialog.tsx"

type Receipt = typeof RestoreReceipt.Type

const stages = {
  checking: "Checking the restore point",
  frozen: "Pausing background work",
  copying: "Saving a safety copy",
  swapping: "Replacing the data",
  migrating: "Preparing the data for this version",
  reconciling: "Checking schedules and messages already sent",
  verifying: "Checking that the app opens",
  activating: "Opening the app",
  complete: "Restored",
  recovering: "Going back to the safety copy",
  recovered: "The restore failed. Recovered from the safety copy.",
  blocked: "The restore stopped"
} satisfies Record<Receipt["stage"], string>

const count = (amount: number, one: string, many: string) => amount + " " + (amount === 1 ? one : many)

function RestoreStatus({ receipt, disabled, repair }: { receipt: Receipt; disabled: boolean; repair: () => void }) {
  const format = useFormat()
  const { href } = useScreen()
  const { slug, stage, scheduled, removed, suppressed, uncertain, quarantined } = receipt
  const blocked = stage === "blocked"
  const failed = blocked || stage === "recovered"

  return (
    <Alert
      announce
      tone={blocked ? "danger" : failed || uncertain + quarantined > 0 ? "warning" : "info"}
      title={humanize(slug) + ": " + stages[stage]}
      action={blocked && <Button size="sm" variant="secondary" disabled={disabled} onClick={repair}>Repair</Button>}
    >
      <div className="grid gap-1.5">
        {blocked && <p>Check that your server has free space, then repair it. Your data and its copy are kept.</p>}
        {uncertain > 0 && (
          <p>
            {count(uncertain, "message", "messages")} may or may not have been sent. Check before you retry in{" "}
            <a className="underline" href={href("runs")}>Runs</a>.
          </p>
        )}
        {quarantined > 0 && (
          <p>
            {count(quarantined, "job is", "jobs are")} on hold. Look at{" "}
            <a className="underline" href={href("schedules")}>Schedules</a> before you start new work.
          </p>
        )}
        <Disclosure label="Details">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs">
            <dt>Last change</dt>
            <dd>{format.when(receipt.at, Date.now())}</dd>
            {receipt.requiredBytes > 0 && (
              <>
                <dt>Free space needed</dt>
                <dd>{format.bytes(receipt.requiredBytes)}</dd>
              </>
            )}
            <dt>Background work</dt>
            <dd>
              {scheduled} scheduled, {removed} timers removed, {suppressed} repeats skipped
            </dd>
            <dt>Restore</dt>
            <dd>
              <Identifier value={receipt.ticket} />
            </dd>
            <dt>Restore point</dt>
            <dd>
              <Identifier value={receipt.point} />
            </dd>
          </dl>
        </Disclosure>
      </div>
    </Alert>
  )
}

/**
 * The restores that are running or need the owner. `app` keeps to one app, whose page also shows a finished one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RestoreNotices({ host, requests, app }: {
  host: typeof HostStatus.Type
  requests: HostRequests
  app?: string | undefined
}) {
  const [repairing, repair] = useState<Receipt>()
  const shown = host.restores?.filter((row) =>
    app ? row.id === app : restoreActive(row.stage) || row.stage !== "complete" || row.uncertain + row.quarantined > 0
  )

  return (
    <>
      {shown?.map((receipt) => (
        <RestoreStatus
          key={receipt.ticket}
          receipt={receipt}
          disabled={requests.disabled}
          repair={() => repair(receipt)}
        />
      ))}
      {repairing && (
        <RestorePointDialog
          host={host}
          choice={{ action: "repairRestore", app: repairing }}
          requests={requests}
          close={() => repair(undefined)}
        />
      )}
    </>
  )
}
