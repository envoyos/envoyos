import { FilterChoices } from "@envoyos/ui/filter-menu"
import { ViewIcon } from "@envoyos/ui/view-icon"
/**
 * The data table page's invoices: rows, columns, and the live demo where row menus, the status filter and
 * the bulk bar change the rows they act on.
 */
import { createContext, use, useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import {
  DataTable,
  DataTableAction,
  type DataTableColumns,
  dataTableColumns,
  type DataTableRow,
  Highlight
} from "@envoyos/ui/data-table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  BanknoteIcon,
  CheckIcon,
  CopyIcon,
  CreditCardIcon,
  DownloadIcon,
  EllipsisIcon,
  EyeIcon,
  SendIcon,
  type SystemIcon,
  WalletIcon,
  XIcon
} from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

import { copyText } from "./clipboard.ts"
import { type Payment, PAYMENTS } from "./samples/team.ts"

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

const STATUSES = Object.keys(STATUS) as ReadonlyArray<Payment["status"]>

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

const INITIAL_SORT = [{ id: "issued", desc: true }] as const

const VIEW_ICON = <EyeIcon aria-hidden="true" />
const COPY_ICON = <CopyIcon aria-hidden="true" />
const DOWNLOAD_ICON = <DownloadIcon aria-hidden="true" />
const PAID_ICON = <CheckIcon aria-hidden="true" />
const REMIND_ICON = <SendIcon aria-hidden="true" />
const VOID_ICON = <XIcon aria-hidden="true" />

/** What a menu or the bulk bar does to invoices: set their status, or void (remove) them. */
type Change = { readonly status: Payment["status"] } | "void"

type ApplyChange = (ids: ReadonlyArray<string>, change: Change) => void

// The actions column is defined once, outside any render, so its cells reach the table's state through context.
const ChangeContext = createContext<ApplyChange>(() => undefined)

function ActionsHeader() {
  return <span className="sr-only">Actions</span>
}

function InvoiceActions({ row }: { readonly row: DataTableRow<InvoiceRow> }) {
  const invoice = row.original
  const onChange = use(ChangeContext)
  const view = useCallback(
    () =>
      toast(`${invoice.id} for ${invoice.customer}`, {
        description: `${formatAmount(invoice.amount)}, issued ${invoice.date}`
      }),
    [invoice]
  )
  const copy = useCallback(() => {
    void copyText(invoice.id, () => toast.success(`Copied ${invoice.id}`))
  }, [invoice.id])
  const download = useCallback(() => toast(`Downloaded ${invoice.id}.pdf`), [invoice.id])
  const remind = useCallback(() => toast.success("Reminder sent", { description: invoice.email }), [invoice.email])
  const markPaid = useCallback(() => onChange([invoice.id], { status: "paid" }), [invoice.id, onChange])
  const voidInvoice = useCallback(() => onChange([invoice.id], "void"), [invoice.id, onChange])
  const unpaid = invoice.status === "pending" || invoice.status === "failed"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${invoice.id}`}>
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem icon={VIEW_ICON} onSelect={view}>
          View invoice
        </DropdownMenuItem>
        <DropdownMenuItem icon={COPY_ICON} onSelect={copy}>
          Copy invoice number
        </DropdownMenuItem>
        <DropdownMenuItem icon={DOWNLOAD_ICON} onSelect={download}>
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={REMIND_ICON} onSelect={remind} disabled={!unpaid}>
          Send a reminder
        </DropdownMenuItem>
        <DropdownMenuItem icon={PAID_ICON} onSelect={markPaid} disabled={!unpaid}>
          Mark paid
        </DropdownMenuItem>
        <DropdownMenuItem icon={VOID_ICON} destructive onSelect={voidInvoice}>
          Void
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function BulkActions({
  rows,
  onChange
}: {
  readonly rows: ReadonlyArray<DataTableRow<InvoiceRow>>
  readonly onChange: ApplyChange
}) {
  const ids = useMemo(() => rows.map((row) => row.original.id), [rows])
  const markPaid = useCallback(() => onChange(ids, { status: "paid" }), [ids, onChange])
  const copy = useCallback(() => {
    void copyText(ids.join("\n"), () => toast.success(`Copied ${ids.length} invoice numbers`))
  }, [ids])
  const exportRows = useCallback(() => toast(`Exported ${ids.length} rows as CSV`), [ids.length])
  const voidInvoices = useCallback(() => onChange(ids, "void"), [ids, onChange])
  return (
    <>
      <DataTableAction onClick={markPaid}>
        <CheckIcon aria-hidden="true" />
        Mark paid
      </DataTableAction>
      <DataTableAction onClick={copy}>
        <CopyIcon aria-hidden="true" />
        Copy
      </DataTableAction>
      <DataTableAction onClick={exportRows}>
        <DownloadIcon aria-hidden="true" />
        Export
      </DataTableAction>
      <DataTableAction tone="danger" onClick={voidInvoices}>
        <XIcon aria-hidden="true" />
        Void
      </DataTableAction>
    </>
  )
}

const WITH_ACTIONS = helper.columns([
  ...COLUMNS,
  helper.display({
    id: "actions",
    header: ActionsHeader,
    cell: InvoiceActions,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false
  })
])

/** Invoices whose row menus, status filter and bulk bar change the rows. */
export function InvoicesTable({
  initial,
  label,
  searchPlaceholder,
  virtualHeight,
  initialHidden
}: {
  readonly initial: ReadonlyArray<InvoiceRow>
  readonly label: string
  readonly searchPlaceholder: string
  readonly virtualHeight?: number
  readonly initialHidden?: ReadonlyArray<string>
}) {
  const [invoices, setInvoices] = useState(initial)
  const [shown, setShown] = useState<ReadonlyArray<string>>(STATUSES)

  const change = useCallback((ids: ReadonlyArray<string>, next: Change) => {
    const targets = new Set(ids)
    const label = ids.length === 1 ? ids[0] : `${ids.length} invoices`
    if (next === "void") {
      setInvoices((current) => current.filter((invoice) => !targets.has(invoice.id)))
      toast(`Voided ${label}`, {
        action: {
          label: "Undo",
          onAction: () =>
            setInvoices((current) =>
              initial.filter((invoice) => targets.has(invoice.id) || current.some((row) => row.id === invoice.id))
                .map((invoice) => current.find((row) => row.id === invoice.id) ?? invoice)
            )
        }
      })
      return
    }
    setInvoices((current) =>
      current.map((invoice) => (targets.has(invoice.id) ? { ...invoice, status: next.status } : invoice))
    )
    toast.success(`Marked ${label} as ${STATUS[next.status].label.toLowerCase()}`)
  }, [initial])

  const bulkActions = useCallback(
    (rows: ReadonlyArray<DataTableRow<InvoiceRow>>) => <BulkActions rows={rows} onChange={change} />,
    [change]
  )
  const visible = useMemo(() => invoices.filter((invoice) => shown.includes(invoice.status)), [invoices, shown])
  const filtered = shown.length < STATUSES.length
  const toolbar = useMemo(
    () => (
      <DropdownMenu>
        <DropdownMenuTrigger variant={filtered ? "soft" : "secondary"}>
          <ViewIcon name="filter" />
          {filtered ? `Status, ${shown.length} of ${STATUSES.length}` : "Status"}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <FilterChoices
            label="Show invoices"
            options={STATUSES}
            value={shown}
            change={setShown}
            renderValue={(_, value) => {
              const status = STATUS[value as Payment["status"]]
              return <Badge tone={status.tone}>{status.label}</Badge>
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    [filtered, shown]
  )

  return (
    <ChangeContext value={change}>
      <DataTable
        data={visible}
        columns={WITH_ACTIONS}
        getRowId={getRowId}
        label={label}
        searchPlaceholder={searchPlaceholder}
        selectable
        rowLabel={rowLabel}
        bulkActions={bulkActions}
        initialSorting={INITIAL_SORT}
        pageSize={6}
        toolbar={toolbar}
        {...(virtualHeight === undefined ? {} : { virtualHeight })}
        {...(initialHidden === undefined ? {} : { initialHidden })}
      />
    </ChangeContext>
  )
}
