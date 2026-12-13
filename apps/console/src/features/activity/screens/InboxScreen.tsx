import { useTablePreferences } from "@envoyos/react/TablePreferences"
import { AppLabel } from "@envoyos/ui/app-label"
import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"
import { Notification } from "../components/Notification.tsx"

const column = dataTableColumns<Entry>()
const notification = column.accessor(title, {
  id: "notification",
  header: "Notification",
  enableHiding: false,
  cell: ({ row }) => <Notification item={row.original} />
})
const received = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit"
})

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InboxScreen() {
  const { rows } = useScreen()
  const preferences = useTablePreferences("inbox")
  const columns = column.columns([
    notification,
    column.accessor(keyOf, {
      id: "id",
      header: "ID",
      cell: ({ getValue }) => <code className="select-all text-xs text-fg-muted">{getValue()}</code>
    }),
    column.accessor((item) => String(item.app ?? "system"), {
      id: "app",
      header: "Application",
      cell: ({ getValue }) => <AppLabel app={getValue()} />
    }),
    ...(rows.some((item) => item.category || item.kind) ?
      [column.accessor((item) => String(item.category ?? item.kind ?? "—"), {
        id: "category",
        header: "Category",
        cell: ({ getValue }) => <span className="capitalize text-fg-muted">{getValue().replaceAll("_", " ")}</span>
      })] :
      []),
    column.accessor(state, { id: "status", header: "Status", cell: ({ row }) => <Status row={row.original} /> }),
    column.accessor((item) => Number(item.updated ?? item.created), {
      id: "updated",
      header: "Updated",
      cell: ({ getValue }) => {
        const date = new Date(getValue())
        return Number.isFinite(date.getTime())
          ? (
            <time
              className="text-xs text-fg-muted tabular-nums"
              dateTime={date.toISOString()}
              title={date.toLocaleString()}
            >
              {received.format(date)}
            </time>
          )
          : "—"
      }
    })
  ])
  return (
    <ResourceList
      render={(records) => (
        <div className="px-3 pb-16 @min-[720px]:px-[22px]">
          <DataTable
            preferences={preferences}
            initialHidden={["id"]}
            label="Inbox"
            searchable={false}
            columns={columns}
            data={records}
            getRowId={keyOf}
            pageSize={50}
            toolbar={
              <span className="text-xs text-fg-muted">
                {records.length} {records.length === 1 ? "notification" : "notifications"}
              </span>
            }
            className="[&_table]:text-[13px] [&_tbody_tr]:relative [&_tbody_tr:hover]:bg-hover [&_tbody_tr:focus-within]:bg-hover"
          />
        </div>
      )}
    />
  )
}
