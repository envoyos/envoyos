/**
 * The page header actions: signal filters, the time range, search and refresh.
 * @stability unstable
 * @since 0.0.1
 */
import { plainOptions, ViewMenu } from "@envoyos/ui/filter-menu"
import { IconButton } from "@envoyos/ui/icon-button"
import { RefreshCwIcon, Search } from "@envoyos/ui/icons"

import { useScreen } from "../../../hooks/useScreen.ts"
import { windows } from "../../../lib/routeView.ts"
import { TraceFilters } from "../../observability/components/TraceFilters.tsx"
import { pageDefinitions } from "../model/pages.ts"

/**
 * The actions the current page definition enables. `update` writes one search parameter.
 * @internal
 */
export function PageActions({ collapsed, search, refresh, update }: {
  collapsed: boolean
  search: () => void
  refresh: () => void
  update: (key: string, value: string) => void
}) {
  const { view } = useScreen()
  const { page, id, since } = view
  const { signals, timeRange } = pageDefinitions[page]

  return (
    <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 text-xs">
      {!id && signals && <TraceFilters view={view} traces={signals === "traces"} update={update} />}
      {timeRange && (
        <ViewMenu
          label="Time range"
          value={since}
          options={plainOptions(windows)}
          onValueChange={(value) => update("since", value)}
        />
      )}
      <IconButton
        aria-label="Refresh"
        onClick={refresh}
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
