import { useLive } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import { RefreshCwIcon, Search } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { useScreen } from "../../../hooks/useScreen.ts"
import { windows } from "../../../lib/view.ts"
import { TraceFilters } from "../../observability/components/TraceFilters.tsx"

function Watch({ origin, refresh }: { origin: string; refresh: () => void }) {
  const connection = useLive({ baseUrl: origin + "/system", app: "system" }, refresh)
  return connection === "disconnected"
    ? (
      <div
        className="popup-surface pointer-events-none fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-lg px-3 py-2 text-xs text-fg-muted"
        role="status"
      >
        Reconnecting…
      </div>
    )
    : null
}

/** @internal */
export function PageActions({ collapsed, search, origin, refresh, update }: {
  collapsed: boolean
  search: () => void
  origin: string
  refresh: () => void
  update: (key: string, value: string) => void
}) {
  const { operator, view, selected, rows, act, pending } = useScreen()
  const { page, id, since } = view
  return (
    <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 text-xs">
      {!operator.preview && <Watch origin={origin} refresh={refresh} />}
      {pending && page === "inbox" && view.inbox !== "alerts" && <SkeletonBox width={104} height={24} radius={12} />}
      {page === "inbox" && view.inbox !== "alerts" && !selected &&
        rows.some((row) => row.status === "Unread") && (
        <Button size="sm" variant="ghost" onClick={() => act("readAll", { name: "Inbox" })}>
          Mark all as read
        </Button>
      )}
      {!id && ["traces", "logs", "metrics", "errors"].includes(page) && (
        <TraceFilters view={view} operator={operator} update={update} />
      )}
      {["overview", "metrics", "logs", "errors", "database", "traces", "infrastructure"].includes(page) && (
        <ViewMenu
          label="Time range"
          value={since}
          options={windows}
          change={(value) => update("since", value)}
        />
      )}
      <IconButton
        aria-label="Refresh"
        onClick={() => {
          refresh()
          if (selected && operator.preview) operator.detail(view).invalidate()
        }}
      >
        <RefreshCwIcon size={14} />
      </IconButton>
      <IconButton
        className={collapsed ? "" : "md:hidden"}
        aria-label="Find page"
        onClick={search}
      >
        <Search size={16} />
      </IconButton>
    </div>
  )
}
