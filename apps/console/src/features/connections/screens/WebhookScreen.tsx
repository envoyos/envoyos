/**
 * Webhook details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"

import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  const { result } = useQuery(screen.operator.detail(screen.view))

  if (result._tag !== "Success") return null

  const deliveries = result.value
  const failed = deliveries.filter((delivery) => delivery.state === "failed").length

  return (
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
  )
}
