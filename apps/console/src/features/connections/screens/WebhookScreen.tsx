/**
 * Webhook details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"

import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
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

  const { result } = useQuery(screen.operator.detail(screen.view))

  if (!row) return null

  const deliveries = result._tag === "Success" ? result.value : undefined
  const failed = deliveries?.filter((delivery) => delivery.state === "failed").length

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Rotate signing key</Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={mutation.result.waiting}
          onClick={() => mutation.submit({ row, key: crypto.randomUUID(), value: "" })}
        >
          {row.enabled ? "Disable" : "Enable"} webhook
        </Button>
        {open && <WebhookDialog current={row} close={() => setOpen(false)} />}
        {mutation.result._tag === "Failure" && <span role="alert">Could not update webhook.</span>}
      </div>
      {Number(row.rejected) > 0 && (
        <p className="mb-3 text-warning-fg">
          {String(row.rejected)} rejected · {String(row.lastFailure ?? "Check signing key")}
        </p>
      )}
      {deliveries && (
        <section className="rounded-lg border border-hairline p-4">
          <h3>Recent deliveries</h3>
          <p className="mt-1 text-xs text-fg-muted">
            {deliveries.length ? failed + " failed out of " + deliveries.length : "No deliveries"}
          </p>
          <div className="mt-3 flex gap-1 empty:hidden">
            {deliveries.slice(0, 48).map((delivery) => (
              <span
                key={String(delivery.id)}
                title={String(delivery.state)}
                className={"h-6 max-w-3 flex-1 rounded-sm " + (delivery.state === "failed"
                  ? "bg-danger"
                  : delivery.state === "delivered"
                  ? "bg-teal-500"
                  : "bg-icon-muted")}
              />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
