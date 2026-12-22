/**
 * Data table example: invoices whose row menus, status filter and bulk bar change the rows they act on.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { DataTable, DataTableAction, dataTableColumns, type DataTableRow, Highlight } from "@envoyos/ui/data-table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { FilterChoices } from "@envoyos/ui/filter-menu"
import {
  BanknoteIcon,
  CheckIcon,
  CopyIcon,
  CreditCardIcon,
  DownloadIcon,
  EllipsisIcon,
  EyeIcon,
  SendIcon,
  WalletIcon,
  XIcon
} from "@envoyos/ui/icons"
import { Status, type StatusKind } from "@envoyos/ui/status"
import { toast } from "@envoyos/ui/toast"
import { ViewIcon } from "@envoyos/ui/view-icon"
import { createContext, use, useMemo, useState } from "react"

type InvoiceStatus = "paid" | "pending" | "failed" | "refunded"

interface Invoice {
  readonly id: string
  readonly customer: string
  readonly email: string
  readonly amount: number
  readonly status: InvoiceStatus
  readonly method: "card" | "bank" | "paypal"
  readonly issued: number
}

const INVOICES: ReadonlyArray<Invoice> = [
  {
    id: "INV-1042",
    customer: "Acme",
    email: "billing@acme.example",
    amount: 1250,
    status: "paid",
    method: "card",
    issued: Date.parse("2026-12-09")
  },
  {
    id: "INV-1041",
    customer: "Globex",
    email: "ap@globex.example",
    amount: 420,
    status: "pending",
    method: "bank",
    issued: Date.parse("2026-12-08")
  },
  {
    id: "INV-1040",
    customer: "Initech",
    email: "finance@initech.example",
    amount: 89,
    status: "failed",
    method: "card",
    issued: Date.parse("2026-12-07")
  },
  {
    id: "INV-1039",
    customer: "Umbrella",
    email: "pay@umbrella.example",
    amount: 3200,
    status: "paid",
    method: "paypal",
    issued: Date.parse("2026-12-06")
  },
  {
    id: "INV-1038",
    customer: "Hooli",
    email: "billing@hooli.example",
    amount: 640,
    status: "refunded",
    method: "card",
    issued: Date.parse("2026-12-04")
  },
  {
    id: "INV-1037",
    customer: "Vandelay Industries",
    email: "ap@vandelay.example",
    amount: 9800,
    status: "paid",
    method: "bank",
    issued: Date.parse("2026-12-03")
  },
  {
    id: "INV-1036",
    customer: "Cyberdyne",
    email: "billing@cyberdyne.example",
    amount: 2150,
    status: "pending",
    method: "card",
    issued: Date.parse("2026-12-01")
  },
  {
    id: "INV-1035",
    customer: "Soylent",
    email: "pay@soylent.example",
    amount: 310,
    status: "paid",
    method: "card",
    issued: Date.parse("2026-11-29")
  }
]

const STATUS: Record<InvoiceStatus, { readonly label: string; readonly kind: StatusKind }> = {
  paid: { label: "Paid", kind: "success" },
  pending: { label: "Pending", kind: "waiting" },
  failed: { label: "Failed", kind: "failed" },
  refunded: { label: "Refunded", kind: "neutral" }
}

const STATUSES: ReadonlyArray<InvoiceStatus> = ["paid", "pending", "failed", "refunded"]

const isInvoiceStatus = (value: string): value is InvoiceStatus => value in STATUS

const METHOD = {
  card: { label: "Card", Icon: CreditCardIcon },
  bank: { label: "Bank transfer", Icon: BanknoteIcon },
  paypal: { label: "PayPal", Icon: WalletIcon }
} as const

const formatDate = (issued: number) =>
  new Date(issued).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })

const formatAmount = (amount: number) => `$${amount.toLocaleString()}`

/** What a row menu or the bulk bar does to invoices: set their status, or void (remove) them. */
type Change = { readonly status: InvoiceStatus } | "void"

type ApplyChange = (ids: ReadonlyArray<string>, change: Change) => void

// The columns are defined once, outside any render, so the actions cell reaches the table's state through context.
const ChangeContext = createContext<ApplyChange>(() => undefined)

function InvoiceActions({ row }: { readonly row: DataTableRow<Invoice> }) {
  const invoice = row.original
  const onChange = use(ChangeContext)
  const unpaid = invoice.status === "pending" || invoice.status === "failed"

  const copy = () => {
    navigator.clipboard.writeText(invoice.id).then(
      () => toast.success(`Copied ${invoice.id}`),
      () => toast.error(`Couldn’t copy ${invoice.id}`)
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${invoice.id}`}>
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          icon={<EyeIcon aria-hidden="true" />}
          onSelect={() =>
            toast(`${invoice.id} for ${invoice.customer}`, {
              description: `${formatAmount(invoice.amount)}, issued ${formatDate(invoice.issued)}`
            })}
        >
          View invoice
        </DropdownMenuItem>
        <DropdownMenuItem icon={<CopyIcon aria-hidden="true" />} onSelect={copy}>
          Copy invoice number
        </DropdownMenuItem>
        <DropdownMenuItem
          icon={<DownloadIcon aria-hidden="true" />}
          onSelect={() => toast(`Downloaded ${invoice.id}.pdf`)}
        >
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          icon={<SendIcon aria-hidden="true" />}
          onSelect={() => toast.success("Reminder sent", { description: invoice.email })}
          disabled={!unpaid}
        >
          Send a reminder
        </DropdownMenuItem>
        <DropdownMenuItem
          icon={<CheckIcon aria-hidden="true" />}
          onSelect={() => onChange([invoice.id], { status: "paid" })}
          disabled={!unpaid}
        >
          Mark paid
        </DropdownMenuItem>
        <DropdownMenuItem
          icon={<XIcon aria-hidden="true" />}
          destructive
          onSelect={() => onChange([invoice.id], "void")}
        >
          Void
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const helper = dataTableColumns<Invoice>()

const COLUMNS = helper.columns([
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
      const { label, kind } = STATUS[getValue()]

      return <Status kind={kind} pill>{label}</Status>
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
  }),
  helper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: InvoiceActions,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false
  })
])

const NEWEST_FIRST = [{ id: "issued", desc: true }]

// The table keeps selection by row id, and wants the same functions on every render.
const invoiceId = (invoice: Invoice) => invoice.id

/**
 * Invoices whose row menus, status filter and bulk bar change the rows they act on.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Invoices() {
  const [invoices, setInvoices] = useState(INVOICES)
  const [shown, setShown] = useState<ReadonlyArray<string>>(STATUSES)

  const change: ApplyChange = (ids, next) => {
    const targets = new Set(ids)
    const label = ids.length === 1 ? ids[0] : `${ids.length} invoices`

    if (next === "void") {
      // Keep the voided rows as they are now, so Undo brings back their latest status.
      const voided = invoices.filter((invoice) => targets.has(invoice.id))
      setInvoices(invoices.filter((invoice) => !targets.has(invoice.id)))

      toast(`Voided ${label}`, {
        action: {
          label: "Undo",
          onAction: () =>
            setInvoices((current) => [
              ...current,
              ...voided.filter((invoice) => !current.some((row) => row.id === invoice.id))
            ])
        }
      })

      return
    }

    setInvoices(invoices.map((invoice) => targets.has(invoice.id) ? { ...invoice, status: next.status } : invoice))
    toast.success(`Marked ${label} as ${STATUS[next.status].label.toLowerCase()}`)
  }

  const bulkActions = (rows: ReadonlyArray<DataTableRow<Invoice>>) => {
    const ids = rows.map((row) => row.original.id)

    const copy = () => {
      navigator.clipboard.writeText(ids.join("\n")).then(
        () => toast.success(`Copied ${ids.length} invoice numbers`),
        () => toast.error("Couldn’t copy the invoice numbers")
      )
    }

    return (
      <>
        <DataTableAction onClick={() => change(ids, { status: "paid" })}>
          <CheckIcon aria-hidden="true" />
          Mark paid
        </DataTableAction>
        <DataTableAction onClick={copy}>
          <CopyIcon aria-hidden="true" />
          Copy
        </DataTableAction>
        <DataTableAction onClick={() => toast(`Exported ${ids.length} rows as CSV`)}>
          <DownloadIcon aria-hidden="true" />
          Export
        </DataTableAction>
        <DataTableAction tone="danger" onClick={() => change(ids, "void")}>
          <XIcon aria-hidden="true" />
          Void
        </DataTableAction>
      </>
    )
  }

  const visible = useMemo(() => invoices.filter((invoice) => shown.includes(invoice.status)), [invoices, shown])
  const filtered = shown.length < STATUSES.length

  const toolbar = (
    <DropdownMenu>
      <DropdownMenuTrigger variant={filtered ? "soft" : "secondary"}>
        <ViewIcon name="filter" />
        {filtered ? `Status, ${shown.length} of ${STATUSES.length}` : "Status"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <FilterChoices
          label="Show invoices"
          options={STATUSES.map((value) => ({ value, label: STATUS[value].label }))}
          value={shown}
          onValueChange={setShown}
          renderOption={({ value, label }) =>
            isInvoiceStatus(value) ? <Status kind={STATUS[value].kind} pill>{label}</Status> : label}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <ChangeContext value={change}>
      <DataTable
        data={visible}
        columns={COLUMNS}
        getRowId={invoiceId}
        label="Invoices"
        searchPlaceholder="Search invoices and customers"
        selectable
        rowLabel={invoiceId}
        bulkActions={bulkActions}
        initialSorting={NEWEST_FIRST}
        pageSize={6}
        toolbar={toolbar}
      />
    </ChangeContext>
  )
}
