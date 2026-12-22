/**
 * Tests the webhook delivery summary.
 */
import { assert, it } from "@effect/vitest"

import { type Delivery, deliverySummary } from "../../src/features/connections/model/webhook.ts"

const delivery = (index: number, patch: Pick<Delivery, "state" | "direction">): Delivery => ({
  id: String(index),
  created: index,
  ...patch
})

it("counts failures among outgoing deliveries only", () => {
  const incoming = Array.from(
    { length: 100 },
    (_, index) => delivery(index, { state: "received", direction: "incoming" })
  )
  const outgoing = [
    delivery(100, { state: "failed", direction: "outgoing" }),
    delivery(101, { state: "delivered", direction: "outgoing" })
  ]

  assert.deepStrictEqual(deliverySummary(incoming), { failed: 0, total: 0, received: 100 })
  assert.deepStrictEqual(deliverySummary([...incoming, ...outgoing]), { failed: 1, total: 2, received: 100 })
})
