/**
 * Invoice rows and columns for the browser fixtures in `controls.html`, which the e2e suite drives.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { type DataTableColumns, dataTableColumns, Highlight } from "@envoyos/ui/data-table"
import { BanknoteIcon, CreditCardIcon, type SystemIcon, WalletIcon } from "@envoyos/ui/icons"

interface Payment {
  readonly id: string
  readonly customer: string
  readonly email: string
  readonly amount: number
  readonly status: "paid" | "pending" | "failed" | "refunded"
  readonly method: "card" | "bank" | "paypal"
  readonly date: string
}

const PAYMENTS: ReadonlyArray<Payment> = [
  {
    id: "INV-1042",
    customer: "Acme Inc.",
    email: "billing@acme.com",
    amount: 1250,
    status: "paid",
    method: "card",
    date: "Dec 9"
  },
  {
    id: "INV-1041",
    customer: "Globex",
    email: "ap@globex.com",
    amount: 420,
    status: "pending",
    method: "bank",
    date: "Dec 8"
  },
  {
    id: "INV-1040",
    customer: "Initech",
    email: "finance@initech.com",
    amount: 89,
    status: "failed",
    method: "card",
    date: "Dec 7"
  },
  {
    id: "INV-1039",
    customer: "Umbrella",
    email: "pay@umbrella.com",
    amount: 3200,
    status: "paid",
    method: "paypal",
    date: "Dec 6"
  },
  {
    id: "INV-1038",
    customer: "Hooli",
    email: "billing@hooli.com",
    amount: 640,
    status: "refunded",
    method: "card",
    date: "Dec 4"
  },
  {
    id: "INV-1037",
    customer: "Vandelay Industries",
    email: "ap@vandelay.com",
    amount: 9800,
    status: "paid",
    method: "bank",
    date: "Dec 3"
  },
  {
    id: "INV-1036",
    customer: "Cyberdyne",
    email: "billing@cyberdyne.com",
    amount: 2150,
    status: "pending",
    method: "card",
    date: "Dec 1"
  },
  {
    id: "INV-1035",
    customer: "Soylent",
    email: "pay@soylent.com",
    amount: 310,
    status: "paid",
    method: "card",
    date: "Nov 29"
  }
]

export interface InvoiceRow extends Payment {
  readonly issued: number
}

const STATUS: Record<
  Payment["status"],
  { readonly label: string; readonly tone: "info" | "live" | "neutral" | "danger" }
> = {
  paid: { label: "Paid", tone: "live" },
  pending: { label: "Pending", tone: "info" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" }
}

const METHOD: Record<Payment["method"], { readonly label: string; readonly Icon: SystemIcon }> = {
  card: { label: "Card", Icon: CreditCardIcon },
  bank: { label: "Bank transfer", Icon: BanknoteIcon },
  paypal: { label: "PayPal", Icon: WalletIcon }
}

const formatDate = (issued: number) =>
  new Date(issued).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })

const formatAmount = (amount: number) => `$${amount.toLocaleString()}`

export const INVOICES: ReadonlyArray<InvoiceRow> = PAYMENTS.map((payment) => ({
  ...payment,
  issued: Date.parse(`${payment.date} 2026 UTC`)
}))

const helper = dataTableColumns<InvoiceRow>()

const invoiceColumns = helper.columns([
  helper.accessor("id", {
    header: "Invoice",
    cell: ({ row }) => (
      <span className="block truncate font-medium" title={row.original.id}>
        <Highlight text={row.original.id} />
      </span>
    )
  }),
  helper.accessor("customer", {
    header: "Customer",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 text-fg-muted">
        <Avatar name={row.original.customer} size="xs" />
        <Highlight text={row.original.customer} />
      </span>
    )
  }),
  helper.accessor("method", {
    header: "Method",
    cell: ({ getValue }) => {
      const { label, Icon } = METHOD[getValue()]

      return (
        <span className="flex items-center gap-2 text-fg-muted">
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </span>
      )
    }
  }),
  helper.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => {
      const status = STATUS[getValue()]

      return (
        <Badge tone={status.tone} dot={getValue() === "pending" ? "pulse" : false} size="sm">
          {status.label}
        </Badge>
      )
    }
  }),
  helper.accessor("issued", {
    header: "Issued",
    sortFn: "basic",
    enableGlobalFilter: false,
    cell: ({ getValue }) => <span className="text-fg-muted tabular">{formatDate(getValue())}</span>
  }),
  helper.accessor("amount", {
    header: "Amount",
    sortFn: "basic",
    enableGlobalFilter: false,
    cell: ({ getValue }) => <span className="tabular">{formatAmount(getValue())}</span>
  })
])

/**
 * The invoice columns the catalog's tables share.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const COLUMNS: DataTableColumns<InvoiceRow> = invoiceColumns

export const getRowId = (row: InvoiceRow) => row.id

/**
 * Names each row's checkbox after its invoice number.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const rowLabel = (row: InvoiceRow) => row.id
