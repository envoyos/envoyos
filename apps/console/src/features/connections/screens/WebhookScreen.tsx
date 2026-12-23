/**
 * One webhook endpoint: its admission switch, signing key and recent deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { configureWebhook, redeliver, webhookDeliveriesAtom, webhooksAtom } from "../atoms/webhooks.ts"
import { WebhookDialog } from "../components/WebhookDialog.tsx"
import { type Delivery, deliverySummary, type Webhook } from "../model/webhook.ts"
import { deliveryActions, webhookActions } from "../model/webhookActions.ts"

// Disabling is undone from its toast, so neither direction asks first.
function Admission({ webhook }: { webhook: Webhook }) {
  const { notify } = useScreen()
  const configure = useWrite(configureWebhook(webhook.id))

  const action = webhook.enabled ? webhookActions.disable : webhookActions.enable
  // Undo runs before the list refreshes, so it sends the version this write returned.
  const change = (enabled: boolean, version: number): Promise<void> =>
    configure.submit({ enabled, version }).then((exit) => {
      if (Exit.isFailure(exit)) return

      notify(
        enabled ? webhookActions.enable.receipt : webhookActions.disable.receipt,
        enabled ? undefined : { label: "Undo", run: () => void change(true, exit.value) }
      )
    })

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        loading={configure.pending}
        disabled={configure.pending}
        onClick={() => void change(!webhook.enabled, webhook.version)}
      >
        {action.label}
      </Button>
      {configure.result._tag === "Failure" && !configure.pending && (
        <p role="alert" className="w-full text-xs text-danger-fg">
          {failureTag(configure.result) === "Conflict"
            ? "The signing key changed since you opened this webhook. Review it again before changing it."
            : failureMessage(configure.result) ?? "Couldn’t update the webhook. Try again."}
        </p>
      )}
    </>
  )
}

function Redeliver({ delivery, webhook }: { delivery: Delivery; webhook: string }) {
  const { notify } = useScreen()
  const format = useFormat()
  const retry = useWrite(redeliver(delivery.id))

  const { label, receipt } = deliveryActions.redeliver

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
      <span className="text-fg-muted">{format.when(delivery.created, Date.now())}</span>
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
      {retry.result._tag === "Failure" && (
        <p role="alert" className="w-full">{failureMessage(retry.result) ?? "Couldn’t retry this delivery."}</p>
      )}
    </li>
  )
}

function Deliveries({ webhook }: { webhook: string }) {
  const result = useAtomValue(webhookDeliveriesAtom(webhook))
  const refresh = useAtomRefresh(webhookDeliveriesAtom(webhook))

  const deliveries = AsyncResult.isSuccess(result) ? result.value : undefined
  const summary = deliveries && deliverySummary(deliveries)
  const counts = summary && [
    summary.total > 0 &&
    summary.failed + " failed out of " + summary.total + (summary.total === 1 ? " delivery." : " deliveries."),
    summary.received > 0 && summary.received + " received."
  ].filter(Boolean).join(" ")
  const retryable = deliveries?.filter(deliveryActions.redeliver.available).slice(0, 5) ?? []

  return (
    <section className="min-h-28 rounded-lg border border-hairline p-4">
      <h3 className="font-medium">Recent deliveries</h3>
      {AsyncResult.isInitial(result) && (
        <div role="status" className="mt-1 grid gap-3">
          <span className="sr-only">Loading deliveries</span>
          <div className="flex h-4 items-center">
            <SkeletonBox height={12} width={104} />
          </div>
          <div className="flex gap-1">
            {Array.from({ length: 6 }, (_, index) => <SkeletonBox key={index} width={12} height={24} radius={3} />)}
          </div>
        </div>
      )}
      {AsyncResult.isFailure(result) && (
        <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          Couldn’t load deliveries.
          <Button size="sm" onClick={refresh}>Retry</Button>
        </div>
      )}
      {deliveries && (
        <>
          <p className="mt-1 text-xs text-fg-muted">
            {counts || "No deliveries yet"}
          </p>
          {/* The count above names the outcomes, so the strip only repeats them for sighted owners. */}
          <div aria-hidden className="mt-3 flex gap-1 empty:hidden">
            {deliveries.slice(0, 48).map((delivery) => (
              <span
                key={delivery.id}
                title={humanize(delivery.state)}
                className={"h-6 max-w-3 flex-1 rounded-sm " + (delivery.state === "failed"
                  ? "bg-danger"
                  : delivery.state === "delivered"
                  ? "bg-valid-solid"
                  : "bg-icon-muted")}
              />
            ))}
          </div>
          {retryable.length > 0 && (
            <ul className="mt-3 divide-y divide-hairline border-t border-hairline">
              {retryable.map((delivery) => <Redeliver key={delivery.id} delivery={delivery} webhook={webhook} />)}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function Details({ webhook }: { webhook: Webhook }) {
  const [rotating, setRotating] = useState(false)

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setRotating(true)}>{webhookActions.rotate.label}</Button>
        <Admission webhook={webhook} />
        {rotating && <WebhookDialog current={webhook} close={() => setRotating(false)} />}
      </div>
      {(webhook.rejected ?? 0) > 0 && (
        <p className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs wrap-anywhere text-warning-fg">
          <span>{webhook.rejected} rejected</span>
          <span>{webhook.lastFailure ? humanize(webhook.lastFailure) : "Check the signing key."}</span>
        </p>
      )}
      <Deliveries webhook={webhook.id} />
    </>
  )
}

/**
 * The webhook the route names, keyed by its id so no write result follows the owner to another webhook. The list
 * route renders the pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookScreen() {
  const { webhookId } = useParams({ from: "/_app/webhooks/$webhookId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(webhooksAtom)
  const webhook = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === webhookId)

  if (!webhook) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this webhook"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={webhook.id} webhook={webhook} />
}
