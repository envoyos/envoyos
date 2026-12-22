/**
 * Data table example: skeleton rows while the data loads.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

interface Invoice {
  readonly id: string
  readonly customer: string
  readonly amount: number
}

const INVOICES: ReadonlyArray<Invoice> = [
  { id: "INV-1042", customer: "Acme", amount: 1250 },
  { id: "INV-1041", customer: "Globex", amount: 420 },
  { id: "INV-1040", customer: "Initech", amount: 89 },
  { id: "INV-1039", customer: "Umbrella", amount: 3200 }
]

const helper = dataTableColumns<Invoice>()

const COLUMNS = helper.columns([
  helper.accessor("id", { header: "Invoice" }),
  helper.accessor("customer", { header: "Customer" }),
  helper.accessor("amount", {
    header: "Amount",
    sortFn: "basic",
    cell: ({ getValue }) => <span className="tabular">${getValue().toLocaleString()}</span>
  })
])

const invoiceId = (invoice: Invoice) => invoice.id

/**
 * Skeleton rows while the data loads.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Loading() {
  const [loading, setLoading] = useState(true)

  return (
    <div className="flex w-full flex-col gap-4">
      <Label className="flex items-center gap-3 self-start">
        <Switch checked={loading} onCheckedChange={setLoading} />
        Loading
      </Label>
      <DataTable
        data={INVOICES}
        columns={COLUMNS}
        getRowId={invoiceId}
        label="Invoices, loading"
        loading={loading}
        pageSize={6}
      />
    </div>
  )
}
