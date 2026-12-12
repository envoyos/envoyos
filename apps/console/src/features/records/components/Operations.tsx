/**
 * Search and virtualize long operation catalogs and audit histories.
 * @stability unstable
 * @since 0.0.1
 */
import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"

import { display, type Entry, keyOf, state, title } from "../model/records.ts"

const column = dataTableColumns<Entry>()

/**
 * Retain a record link for direct and keyboard navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function Operations(
  { rows, name, link }: { rows: ReadonlyArray<Entry>; name: string; link: (id: string) => string }
) {
  const columns = column.columns([
    column.accessor(title, {
      id: "title",
      header: "Operation",
      cell: ({ row }) => <a href={link(keyOf(row.original))}>{title(row.original)}</a>
    }),
    column.accessor((item) => String(item.provider ?? item.app ?? item.decision ?? "—"), {
      id: "source",
      header: "Source"
    }),
    column.accessor((item) => item.at ? display("at", item.at) : String(item.risk ?? state(item)), {
      id: "details",
      header: "Details"
    })
  ])

  return (
    <div className="px-5 py-4 overflow-x-auto [&_a:hover]:underline">
      <DataTable
        label={name}
        columns={columns}
        data={rows}
        getRowId={keyOf}
        virtualHeight={Math.max(240, window.innerHeight - 208)}
      />
    </div>
  )
}
