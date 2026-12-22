import { useCallback, useState } from "react"

import { SortMenu } from "@envoyos/ui/sort-menu"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Sort menu",
  group: "Forms",
  order: 20,
  lead: "How a list is ordered: a small quiet button naming the order in use, and a menu of the others.",
  uses: ["@ui-sdk/react/menu"]
}

type Order = "expiring" | "newest" | "oldest"

const ORDERS: ReadonlyArray<{ readonly value: Order; readonly label: string }> = [
  { value: "expiring", label: "Expiring soonest" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" }
]

function Sorted() {
  const [order, setOrder] = useState<Order>("expiring")
  const change = useCallback((next: Order) => setOrder(next), [])
  return <SortMenu options={ORDERS} value={order} onValueChange={change} label="Sort suggestions" />
}

const PROPS = [
  {
    name: "options",
    type: "ReadonlyArray<{ value, label }>",
    description: "The orders offered, in the menu's order."
  },
  { name: "value", type: "string", description: "The order in use, named on the button and checked in the menu." },
  { name: "onValueChange", type: "(value) => void", description: "Runs with the order picked." },
  { name: "label", type: "string", default: "\"Sort\"", description: "What is sorted: the menu's title." }
] as const

export default function SortMenuPage() {
  return (
    <>
      <Section title="Sorting a list">
        <Preview
          height="md"
          code={`<SortMenu options={ORDERS} value={order} onValueChange={setOrder} label="Sort suggestions" />`}
        >
          <Sorted />
        </Preview>
        <Note>
          Home sorts its suggestions with it, beside the page title. Quieter than a segmented control, so the title and
          tabs lead; a sheet on small touch screens.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
