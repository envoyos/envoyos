import { useTablePreferences } from "@envoyos/react/TablePreferences"
import { useScreen } from "../hooks/useScreen.ts"
/**
 * Search and virtualize long operation catalogs and audit histories.
 * @stability unstable
 * @since 0.0.1
 */
import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"

import { ProviderMark } from "@envoyos/ui/provider-mark"
import { display, type Entry, keyOf, state, title } from "../lib/records.ts"
import { Status } from "./Status.tsx"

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
  const preferences = useTablePreferences(useScreen().view.page)
  const columns = column.columns([
    column.accessor(title, {
      id: "title",
      header: "Operation",
      cell: ({ row }) => <a data-record="" href={link(keyOf(row.original))}>{title(row.original)}</a>
    }),
    column.accessor((item) => String(item.provider ?? item.app ?? item.decision ?? "—"), {
      id: "source",
      header: "Source",
      cell: ({ row, getValue }) =>
        typeof row.original.provider === "string"
          ? (
            <span className="inline-flex items-center gap-2">
              <ProviderMark provider={row.original.provider} />
              {getValue()}
            </span>
          )
          : getValue()
    }),
    column.accessor((item) => item.at ? display("at", item.at) : String(item.risk ?? state(item)), {
      id: "details",
      header: "Details",
      cell: ({ row, getValue }) => (
        <div className="flex items-center gap-3">
          {row.original.outcome != null || row.original.status != null ? <Status row={row.original} /> : null}
          <span className="text-xs text-fg-muted tabular-nums">{getValue()}</span>
        </div>
      )
    })
  ])

  return (
    <div className="px-5 py-4 overflow-x-auto [&_a:hover]:underline">
      <DataTable
        preferences={preferences}
        label={name}
        searchable={false}
        columns={columns}
        data={rows}
        getRowId={keyOf}
        virtualHeight={Math.max(240, window.innerHeight - 208)}
      />
    </div>
  )
}
