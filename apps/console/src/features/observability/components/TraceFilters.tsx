/**
 * Trace filters use the registered applications even when the current window is empty.
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { ViewMenu } from "../../../components/ViewMenu.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { keyOf, type View } from "../../../lib/records.ts"

const modes = { all: "All traces", slow: "Slow", failures: "Failed" }
const allApps = "All applications"

/**
 * Keep both filters in the URL for trace detail navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TraceFilters({ operator, view, update }: {
  operator: ReturnType<typeof bind>
  view: View
  update: (key: string, value: string) => void
}) {
  const { result } = useQuery(
    operator.list({ page: "applications", since: view.since, before: "", id: "", mode: "all" })
  )
  const apps = new Set(["system", ...(result._tag === "Success" ? result.value.map(keyOf) : [])])
  if (view.app) apps.add(view.app)

  return (
    <>
      <ViewMenu
        label="Application"
        value={view.app ?? allApps}
        options={[allApps, ...[...apps].sort()]}
        change={(value) => update("app", value === allApps ? "" : value)}
      />
      {view.page === "traces" && (
        <ViewMenu
          label="Trace type"
          value={modes[view.mode]}
          options={Object.values(modes)}
          change={(value) => update("mode", Object.entries(modes).find(([, label]) => label === value)?.[0] ?? "all")}
        />
      )}
    </>
  )
}
