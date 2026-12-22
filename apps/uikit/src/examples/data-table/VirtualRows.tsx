/**
 * Data table example: ten thousand invoices in a virtual scroller that renders only the visible rows.
 * @stability unstable
 * @since 0.0.1
 */
import { DataTable, dataTableColumns, Highlight } from "@envoyos/ui/data-table"
import { Status } from "@envoyos/ui/status"

interface Invoice {
  readonly id: string
  readonly customer: string
  readonly paid: boolean
  readonly amount: number
}

const CUSTOMERS = ["Acme", "Globex", "Initech", "Umbrella", "Hooli", "Soylent"]

const INVOICES: ReadonlyArray<Invoice> = Array.from({ length: 10_000 }, (_, index) => ({
  id: `INV-${20_000 - index}`,
  customer: CUSTOMERS[index % CUSTOMERS.length] ?? "Acme",
  paid: index % 3 !== 0,
  amount: 80 + (index * 37) % 4_000
}))

const helper = dataTableColumns<Invoice>()

const COLUMNS = helper.columns([
  helper.accessor("id", {
    header: "Invoice",
    cell: ({ row }) => <Highlight text={row.original.id} />
  }),
  helper.accessor("customer", {
    header: "Customer",
    cell: ({ row }) => <Highlight text={row.original.customer} />
  }),
  helper.accessor("paid", {
    header: "Status",
    enableGlobalFilter: false,
    cell: ({ getValue }) =>
      getValue() ?
        <Status kind="success" pill>Paid</Status> :
        <Status kind="waiting" pill>Pending</Status>
  }),
  helper.accessor("amount", {
    header: "Amount",
    sortFn: "basic",
    enableGlobalFilter: false,
    cell: ({ getValue }) => <span className="tabular">${getValue().toLocaleString()}</span>
  })
])

const invoiceId = (invoice: Invoice) => invoice.id

/**
 * Ten thousand invoices in a virtual scroller that renders only the visible rows.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function VirtualRows() {
  return (
    <DataTable
      data={INVOICES}
      columns={COLUMNS}
      getRowId={invoiceId}
      label="Ten thousand generated invoices"
      searchPlaceholder="Search 10,000 invoices"
      virtualHeight={480}
      selectable
      rowLabel={invoiceId}
    />
  )
}
