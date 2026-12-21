/**
 * Trace filters use the installed applications even when the current window is empty.
 * @stability unstable
 * @since 0.0.1
 */
import { FilterMenu } from "@envoyos/ui/filter-menu"

import { renderFilterValue } from "../../../components/ViewMenu.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import type { bind } from "../../../lib/atomRegistry.ts"
import type { View } from "../../../lib/records.ts"

const modes = { slow: "Slow", failures: "Failed" }
const allApps = "All applications"

/**
 * Keep both filters in the URL for trace detail navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TraceFilters({ operator, view, traces, update }: {
  operator: ReturnType<typeof bind>
  view: View
  traces: boolean
  update: (key: string, value: string) => void
}) {
  const { identities } = useInstalledApps(operator)
  const apps = new Set(["system", ...[...identities.values()].map(({ slug }) => slug)])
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
      {traces && (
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
