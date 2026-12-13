import { renderFilterValue } from "../../../components/ViewMenu.tsx"
/**
 * Trace filters use the registered applications even when the current window is empty.
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { FilterMenu } from "@envoyos/ui/filter-menu"
import type { bind } from "../../../lib/atomRegistry.ts"
import { keyOf, type View } from "../../../lib/records.ts"

const modes = { slow: "Slow", failures: "Failed" }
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
  const selected = view.app?.split(",") ?? []
  for (const app of selected) apps.add(app)

  return (
    <>
      <FilterMenu
        renderValue={renderFilterValue}
        label="Application"
        all={allApps}
        value={selected}
        options={[...apps].sort()}
        change={(values) => update("app", values.join(","))}
      />
      {view.page === "traces" && (
        <FilterMenu
          renderValue={renderFilterValue}
          label="Trace type"
          all="All traces"
          value={Object.entries(modes).filter(([key]) => view.mode.includes(key)).map(([, label]) => label)}
          options={Object.values(modes)}
          change={(values) =>
            update(
              "mode",
              Object.entries(modes).filter(([, label]) => values.includes(label)).map(([key]) => key).join(",")
            )}
        />
      )}
    </>
  )
}
