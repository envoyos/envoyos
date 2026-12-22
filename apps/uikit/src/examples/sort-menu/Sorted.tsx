/**
 * Sort menu example: a sort menu naming the order in use.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { SortMenu } from "@envoyos/ui/sort-menu"

type Order = "expiring" | "newest" | "oldest"

const ORDERS: ReadonlyArray<{ readonly value: Order; readonly label: string }> = [
  { value: "expiring", label: "Expiring soonest" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" }
]

/**
 * A sort menu naming the order in use.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sorted() {
  const [order, setOrder] = useState<Order>("expiring")

  return <SortMenu options={ORDERS} value={order} onValueChange={setOrder} label="Sort suggestions" />
}
