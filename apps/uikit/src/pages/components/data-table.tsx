/**
 * The Data table page of the UI kit catalog. Sort, search, select and page through rows.
 * @stability unstable
 * @since 0.0.1
 */
import { Kbd } from "@envoyos/ui/kbd"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Empty, { source as emptySource } from "../../examples/data-table/Empty.tsx?example"
import Identifiers, { source as identifiersSource } from "../../examples/data-table/Identifiers.tsx?example"
import Invoices, { source as invoicesSource } from "../../examples/data-table/Invoices.tsx?example"
import Loading, { source as loadingSource } from "../../examples/data-table/Loading.tsx?example"
import VirtualRows, { source as virtualRowsSource } from "../../examples/data-table/VirtualRows.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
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

/**
 * Renders the Data table page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function DataTablePage() {
  return (
    <>
      <Section title="Invoices">
        <Preview height="xl" className="block p-4 sm:p-6" code={invoicesSource}>
          <Invoices />
        </Preview>
      </Section>

      <Section title="Ten thousand rows" lead="Only the visible rows render.">
        <Preview height="xl" className="block p-4 sm:p-6" code={virtualRowsSource}>
          <VirtualRows />
        </Preview>
      </Section>

      <Section title="Copyable identifiers">
        <Preview code={identifiersSource}>
          <Identifiers />
        </Preview>
      </Section>

      <Section title="Loading">
        <Preview height="xl" className="block p-4 sm:p-6" code={loadingSource}>
          <Loading />
        </Preview>
      </Section>

      <Section title="Empty">
        <Preview height="lg" className="block p-4 sm:p-6" code={emptySource}>
          <Empty />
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
