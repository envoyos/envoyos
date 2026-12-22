import { useCallback, useState } from "react"

import { DataTable } from "@envoyos/ui/data-table"
import { Identifier } from "@envoyos/ui/identifier"
import { Kbd } from "@envoyos/ui/kbd"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

import { COLUMNS, getRowId, type InvoiceRow, INVOICES, InvoicesTable } from "../../docs/invoices-table.tsx"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Data table",
  group: "Data",
  order: 3,
  lead: "Sort, search, select and page through rows.",
  uses: [
    "@tanstack/react-table",
    "@tanstack/react-virtual",
    "@tanstack/react-pacer",
    "@tanstack/react-hotkeys"
  ]
}

const DAY = 86_400_000

const manyInvoices = (count: number): ReadonlyArray<InvoiceRow> =>
  Array.from({ length: count }, (_, index) => {
    const base = INVOICES[index % INVOICES.length] as InvoiceRow
    return {
      ...base,
      id: `INV-${20_000 - index}`,
      amount: base.amount + (index * 37) % 500,
      issued: base.issued - index * DAY / 4
    }
  })

const HIDDEN_ON_BIG = ["method"] as const
const MANY = manyInvoices(10_000)
const NO_ROWS: ReadonlyArray<InvoiceRow> = []

function LoadingDemo() {
  const [loading, setLoading] = useState(true)
  const toggle = useCallback((checked: boolean) => setLoading(checked), [])
  return (
    <div className="flex w-full flex-col gap-4">
      <Label className="flex items-center gap-3 self-start">
        <Switch checked={loading} onCheckedChange={toggle} />
        Loading
      </Label>
      <DataTable
        data={INVOICES}
        columns={COLUMNS}
        getRowId={getRowId}
        label="Invoices, loading"
        loading={loading}
        pageSize={6}
      />
    </div>
  )
}

const SHORTCUTS = [
  { keys: ["/"], does: "Focus search" },
  { keys: ["J"], does: "Next row" },
  { keys: ["K"], does: "Previous row" },
  { keys: ["X"], does: "Select the focused row" },
  { keys: ["Esc"], does: "Clear search, then selection" }
] as const

const PROPS = [
  {
    name: "data",
    type: "readonly TData[]",
    description: "Rows. Keep the array stable between renders."
  },
  {
    name: "columns",
    type: "DataTableColumns<TData>",
    description: "From dataTableColumns<TData>().columns([...])."
  },
  {
    name: "getRowId",
    type: "(row: TData) => string",
    description: "Stable ids keep selection across sorting and paging."
  },
  { name: "label", type: "string", description: "Names the table for screen readers." },
  {
    name: "selectable",
    type: "boolean",
    default: "false",
    description: "Checkbox column and the floating bulk bar."
  },
  {
    name: "rowLabel",
    type: "(row: TData) => string",
    description: "Required with selectable. Names each row's checkbox, like \"Select INV-1042\"."
  },
  {
    name: "bulkActions",
    type: "(rows) => ReactNode",
    description: "Buttons in the bulk bar; use DataTableAction."
  },
  {
    name: "virtualHeight",
    type: "number",
    description: "Scroll every row in a box this tall instead of paging."
  },
  {
    name: "pageSize",
    type: "number",
    default: "8",
    description: "Rows per page when not virtual."
  },
  {
    name: "loading",
    type: "boolean",
    default: "false",
    description: "Skeleton rows in place of data."
  },
  {
    name: "initialSorting",
    type: "SortingState",
    description: "Starting sort, like newest first."
  },
  {
    name: "initialHidden",
    type: "readonly string[]",
    description: "Column ids hidden until shown from the Columns menu."
  }
] as const

export default function DataTablePage() {
  return (
    <>
      <Section title="Invoices">
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`const helper = dataTableColumns<Invoice>();
const columns = helper.columns([
  helper.accessor("id", { header: "Invoice", cell: ({ row }) => <Highlight text={row.original.id} /> }),
  helper.accessor("status", { header: "Status" }),
  helper.display({ id: "actions", cell: ({ row }) => <InvoiceActions invoice={row.original} /> }),
]);

<DataTable data={invoices} columns={columns} getRowId={(row) => row.id} label="Invoices"
  selectable rowLabel={(row) => row.id} bulkActions={(rows) => <DataTableAction onClick={markPaid}>Mark paid</DataTableAction>}
  toolbar={<FilterMenu label="Status" all="All statuses" options={statuses} value={selected} change={setSelected} />} />`}
        >
          <InvoicesTable initial={INVOICES} label="Invoices" searchPlaceholder="Search invoices and customers" />
        </Preview>
      </Section>

      <Section
        title="Ten thousand rows"
        lead="Only the visible rows render."
      >
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`<DataTable data={rows} columns={columns} getRowId={getRowId} virtualHeight={480} label="All invoices" selectable rowLabel={(row) => row.id} />`}
        >
          <InvoicesTable
            initial={MANY}
            label="Ten thousand generated invoices"
            searchPlaceholder="Search 10,000 invoices"
            virtualHeight={480}
            initialHidden={HIDDEN_ON_BIG}
          />
        </Preview>
      </Section>

      <Section title="Copyable identifiers">
        <Preview code={"<Identifier value=\"run-8241\" href=\"#invoices\" />"}>
          <div className="flex flex-wrap gap-4">
            <Identifier value="run-8241" href="#invoices" />
            <Identifier value="notice-40" />
          </div>
        </Preview>
      </Section>
      <Section title="Loading">
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`<DataTable loading={isPending} … />`}
        >
          <LoadingDemo />
        </Preview>
      </Section>

      <Section title="Empty">
        <Preview height="lg" className="block p-4 sm:p-6" code={`<DataTable data={[]} … />`}>
          <DataTable
            data={NO_ROWS}
            columns={COLUMNS}
            getRowId={getRowId}
            label="Invoices, none yet"
            pageSize={6}
          />
        </Preview>
      </Section>

      <Section
        title="Keyboard"
        lead="Active while the pointer or focus is in the table."
      >
        <ul className="overflow-hidden rounded-xl shadow-hairline">
          {SHORTCUTS.map((shortcut) => (
            <li
              key={shortcut.does}
              className="flex h-12 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
            >
              {shortcut.keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
              <span className="text-[15px] text-fg">{shortcut.does}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
