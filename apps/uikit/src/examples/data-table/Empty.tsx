/**
 * Data table example: a table with no rows yet.
 * @stability unstable
 * @since 0.0.1
 */
import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"

interface Invoice {
  readonly id: string
  readonly customer: string
  readonly amount: number
}

const NO_INVOICES: ReadonlyArray<Invoice> = []

const helper = dataTableColumns<Invoice>()

const COLUMNS = helper.columns([
  helper.accessor("id", { header: "Invoice" }),
  helper.accessor("customer", { header: "Customer" }),
  helper.accessor("amount", { header: "Amount" })
])

const invoiceId = (invoice: Invoice) => invoice.id

/**
 * A table with no rows yet.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Empty() {
  return <DataTable data={NO_INVOICES} columns={COLUMNS} getRowId={invoiceId} label="Invoices, none yet" pageSize={6} />
}
