import { useTablePreferences } from "@envoyos/react/TablePreferences"
import { AppLabel } from "@envoyos/ui/app-label"
import { DataTable, dataTableColumns } from "@envoyos/ui/data-table"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"

const column = dataTableColumns<Entry>()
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
  const { href, rows } = useScreen()
  const preferences = useTablePreferences("inbox")
  const columns = column.columns([
    column.accessor(title, {
      id: "notification",
      header: "Notification",
      enableHiding: false,
      cell: ({ row, getValue }) => {
        const item = row.original
        const unread = state(item).toLowerCase() === "unread"
        return (
          <a
            data-record=""
            className="block truncate after:absolute after:inset-0 focus-ring"
            href={href("inbox", keyOf(item))}
          >
            <span className={unread ? "font-semibold text-ink" : "font-medium text-fg-muted"}>{getValue()}</span>
            {typeof item.summary === "string" && (
              <span className="block truncate text-xs text-fg-muted">{item.summary}</span>
            )}
          </a>
        )
      }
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
