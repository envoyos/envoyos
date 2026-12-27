/**
 * What one webhook sent or received lately.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { redeliver, webhookDeliveriesAtom } from "../atoms/webhooks.ts"
import { type Delivery, deliverySummary } from "../model/webhook.ts"
import { deliveryActions } from "../model/webhookActions.ts"

function Failed({ delivery, webhook }: { delivery: Delivery; webhook: string }) {
  const { notify } = useScreen()
  const format = useFormat()
  const retry = useWrite(redeliver(delivery.id))

  const { label, receipt } = deliveryActions.redeliver

  return (
    <SettingsRow
      title={<span className="font-normal">Failed {format.ago(delivery.created, Date.now())}</span>}
      hint={retry.message()}
    >
      <Button
        size="sm"
        variant="secondary"
        loading={retry.pending}
        disabled={retry.pending}
        onClick={() =>
          void retry.submit({ webhook }).then((exit) => {
            if (Exit.isSuccess(exit)) notify(receipt)
          })}
      >
        {label}
      </Button>
    </SettingsRow>
  )
}

/**
 * A count, one bar for each call, and a button for each one that failed.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookDeliveries({ webhook }: { webhook: string }) {
  const result = useAtomValue(webhookDeliveriesAtom(webhook))
  const refresh = useAtomRefresh(webhookDeliveriesAtom(webhook))

  const deliveries = AsyncResult.isSuccess(result) ? result.value : undefined
  const summary = deliveries && deliverySummary(deliveries)
  const counts = summary && [
    summary.total > 0 && summary.total + " sent, " + (summary.failed ? summary.failed + " failed." : "none failed."),
    summary.received > 0 && summary.received + " received."
  ].filter(Boolean).join(" ")
  const retryable = deliveries?.filter(deliveryActions.redeliver.available).slice(0, 5) ?? []

  return (
    <SettingsList title="Recent activity" level={3}>
      {AsyncResult.isInitial(result) && (
        <div role="status" className="flex min-h-13 items-center px-4">
          <span className="sr-only">Loading activity</span>
          <SkeletonBox height={12} width={104} />
        </div>
      )}
      {AsyncResult.isFailure(result) && (
        <div role="alert" className="flex min-h-13 items-center justify-between gap-2 px-4 text-[13px] text-fg-muted">
          Couldn’t load recent activity.
          <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
        </div>
      )}
      {deliveries && (
        <div className="grid gap-3 px-4 py-3.5 text-[13px]">
          <p className="tabular-nums text-fg-muted">{counts || "Nothing yet."}</p>
          {/* The count above names the outcomes, so the strip only repeats them for sighted owners. */}
          <div aria-hidden className="flex gap-1 empty:hidden">
            {deliveries.slice(0, 48).map((delivery) => (
              <span
                key={delivery.id}
                title={humanize(delivery.state)}
                className={"h-6 max-w-3 flex-1 rounded-sm " + (delivery.state === "failed"
                  ? "bg-danger"
                  : delivery.state === "delivered" || delivery.state === "received"
                  ? "bg-valid-solid"
                  : "bg-icon-muted")}
              />
            ))}
          </div>
        </div>
      )}
      {retryable.map((delivery) => <Failed key={delivery.id} delivery={delivery} webhook={webhook} />)}
    </SettingsList>
  )
}
