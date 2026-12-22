/**
 * The Table page of the UI kit catalog. Grouped lists and data tables.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import DataTable, { source as dataTableSource } from "../../examples/table/DataTable.tsx?example"
import GroupedLists, { source as groupedListsSource } from "../../examples/table/GroupedLists.tsx?example"
import Stacked, { source as stackedSource } from "../../examples/table/Stacked.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Table",
  group: "Display",
  order: 7,
  lead: "Grouped lists and data tables."
}

const PROPS = [
  { name: "title", type: "ReactNode", description: "GroupedList: heading above the card." },
  {
    name: "title / media / value / trailing",
    type: "ReactNode",
    description: "GroupedListRow: the row's slots."
  },
  {
    name: "onPress",
    type: "() => void",
    description: "GroupedListRow: makes the row a button with a chevron."
  },
  {
    name: "layout",
    type: "\"scroll\" | \"stack\"",
    default: "\"scroll\"",
    description: "Table: scroll sideways or stack rows when narrow."
  },
  {
    name: "containerClassName",
    type: "string",
    description: "Table: classes for the scrolling card."
  },
  {
    name: "sort",
    type: "\"ascending\" | \"descending\" | \"none\"",
    description: "TableHead: sets aria-sort and the arrow."
  },
  { name: "onSort", type: "() => void", description: "TableHead: makes the header a sort button." },
  {
    name: "numeric",
    type: "boolean",
    default: "false",
    description: "TableHead, TableCell: right-align, with tabular figures."
  },
  {
    name: "label",
    type: "string",
    description: "TableCell: the column name shown beside the value when the table stacks."
  },
  {
    name: "data-selected",
    type: "attribute",
    description: "TableRow: marks the row selected (aria-selected works too)."
  },
  {
    name: "detail",
    type: "ReactNode",
    description: "TableValue: the muted second line under a value."
  }
] as const

/**
 * Renders the Table page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TablePage() {
  return (
    <>
      <Section title="Grouped list">
        <Preview height="xl" code={groupedListsSource}>
          <GroupedLists />
        </Preview>
      </Section>

      <Section title="Data table">
        <Preview height="xl" code={dataTableSource}>
          <DataTable />
        </Preview>
      </Section>

      <Section title="Stacked on phones">
        <Preview height="xl" code={stackedSource}>
          <Stacked />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
