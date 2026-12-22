/**
 * Keep recovery progress visible even while the app is missing from host inventory.
 * @stability unstable
 * @since 0.0.1
 */
import { restoreActive, type RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"

type Receipt = typeof RestoreReceipt.Type

const stages = {
  checking: "Checking the recovery point",
  frozen: "Pausing background work",
  copying: "Saving a safety copy",
  swapping: "Replacing the database",
  migrating: "Applying migrations",
  reconciling: "Checking timers and previous deliveries",
  verifying: "Checking app readiness",
  activating: "Activating the restored app",
  complete: "Restore complete",
  recovering: "Recovering from the safety copy",
  recovered: "Restore failed. Recovered from the safety copy.",
  blocked: "Recovery blocked"
} satisfies Record<Receipt["stage"], string>

/**
 * Shows a restore's stage and outcome, and offers `repair` when the restore needs it.
 * @internal
 */
export function RestoreStatus({ receipt, disabled, repair }: {
  receipt: Receipt
  disabled: boolean
  repair: () => void
}) {
  const format = useFormat()
  const { href } = useScreen()

  const { slug, stage, scheduled, removed, suppressed, uncertain, quarantined } = receipt
  const active = restoreActive(stage)
  const blocked = stage === "blocked"

  return (
    <section className="grid min-w-0 gap-2 rounded-lg border border-hairline p-3 text-sm">
      <h3 role={blocked ? "alert" : "status"} className="font-medium">
        <span className="block text-xs text-fg-muted">{humanize(slug)}</span>
        {stages[stage]}
      </h3>
      <p className="text-xs text-fg-muted">
        <time className="block">{format.when(receipt.at, Date.now())}</time>
        {active
          ? "Target generation " + receipt.candidate
          : "Generation " + receipt.generation + " → " + receipt.candidate}
        {receipt.requiredBytes > 0 && (
          <span className="block">Allow {format.bytes(receipt.requiredBytes)} of free space.</span>
        )}
      </p>
      {(!active || scheduled + removed + suppressed > 0) && (
        <div className="flex flex-wrap gap-3 text-xs">
          <span>{scheduled} scheduled</span>
          <span>{removed} timers removed</span>
          <span>{suppressed} duplicate operations skipped</span>
        </div>
      )}
      {uncertain > 0 && (
        <p className="text-warning-fg">
          {uncertain} {uncertain === 1 ? "delivery is" : "deliveries are"}{" "}
          unconfirmed. Check the provider before retrying any action in{" "}
          <a className="underline" href={href("runs")}>Runs</a>.
        </p>
      )}
      {quarantined > 0 && (
        <p className="text-warning-fg">
          {quarantined} {quarantined === 1 ? "item" : "items"} on hold. Review{" "}
          <a className="underline" href={href("schedules")}>Schedules</a>, app permissions and missing files before
          scheduling new work.
        </p>
      )}
      {blocked && (
        <>
          <p>
            Check the host logs and available disk space. Keep the database and any safety copy. After fixing the
            problem, retry this operation.
          </p>
          <Button className="justify-self-start" variant="secondary" size="sm" disabled={disabled} onClick={repair}>
            Repair recovery
          </Button>
        </>
      )}
      <details className="text-xs text-fg-muted">
        <summary>Recovery details</summary>
        <p className="break-all">Operation {receipt.ticket}</p>
        <p className="break-all">Recovery point {receipt.point}</p>
      </details>
    </section>
  )
}
