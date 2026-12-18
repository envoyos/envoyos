/**
 * Webhook details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"

import { Button } from "@envoyos/ui/button"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { WebhookDialog } from "../components/WebhookDialog.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookScreen() {
  const [open, setOpen] = useState(false)
  const screen = useScreen()
  const row = screen.selected

  const mutation = useMutation(screen.operator.command("changeWebhook"))
  useSavedChange(mutation.result._tag === "Success" && !mutation.result.waiting, "Webhook updated")

  const { result, refresh } = useQuery(screen.operator.detail(screen.view))

  if (!row) return null

  const deliveries = result._tag === "Success" ? result.value : undefined
  const failed = deliveries?.filter((delivery) => delivery.state === "failed").length

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Rotate signing key</Button>
        <Button
          size="sm"
          variant="secondary"
          loading={mutation.result.waiting}
          disabled={mutation.result.waiting}
          onClick={() => mutation.submit({ row, key: crypto.randomUUID(), value: "" })}
        >
          {row.enabled ? "Disable" : "Enable"} webhook
        </Button>
        {open && <WebhookDialog current={row} close={() => setOpen(false)} />}
        {mutation.result._tag === "Failure" && <span role="alert">Couldn’t update the webhook. Try again.</span>}
      </div>
      {Number(row.rejected) > 0 && (
        <p className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs wrap-anywhere text-warning-fg">
          <span>{String(row.rejected)} rejected</span>
          <span>{row.lastFailure ? humanize(String(row.lastFailure)) : "Check the signing key."}</span>
        </p>
      )}
      <section className="min-h-28 rounded-lg border border-hairline p-4">
        <h3 className="font-medium">Recent deliveries</h3>
        {result._tag === "Initial" && (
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
        {result._tag === "Failure" && (
          <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            Couldn’t load deliveries.
            <Button size="sm" onClick={refresh}>Retry</Button>
          </div>
        )}
        {deliveries && (
          <>
            <p className="mt-1 text-xs text-fg-muted">
              {deliveries.length ? failed + " failed out of " + deliveries.length : "No deliveries"}
            </p>
            <div className="mt-3 flex gap-1 empty:hidden">
              {deliveries.slice(0, 48).map((delivery) => (
                <span
                  key={String(delivery.id)}
                  title={humanize(String(delivery.state))}
                  className={"h-6 max-w-3 flex-1 rounded-sm " + (delivery.state === "failed"
                    ? "bg-danger"
                    : delivery.state === "delivered"
                    ? "bg-valid-solid"
                    : "bg-icon-muted")}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </>
  )
}
