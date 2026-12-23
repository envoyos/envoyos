/**
 * Trace filters use the installed applications even when the current window is empty.
 * @stability unstable
 * @since 0.0.1
 */
import { FilterMenu } from "@envoyos/ui/filter-menu"

import { renderFilterOption, useFilterOptions } from "../../../components/ViewMenu.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import type { View } from "../../../lib/routeView.ts"

const modes = { slow: "Slow", failures: "Failed" }
const allApps = "All applications"
const appField = { id: "app", label: "Application" }

/**
 * Keep both filters in the URL for trace detail navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TraceFilters({ view, traces, update }: {
  view: View
  traces: boolean
  update: (key: string, value: string) => void
}) {
  const { identities } = useInstalledApps()
  const apps = new Set(["system", ...[...identities.values()].map(({ slug }) => slug)])
  const selected = view.app?.split(",") ?? []
  const appOptions = useFilterOptions(appField)
  for (const app of selected) apps.add(app)

  return (
    <>
      <FilterMenu
        renderOption={renderFilterOption(appField)}
        label="Application"
        all={allApps}
        value={selected}
        options={appOptions([...apps].sort())}
        onValueChange={(values) => update("app", values.join(","))}
      />
      {traces && (
        <FilterMenu
          label="Trace type"
          all="All traces"
          value={Object.keys(modes).filter((key) => view.mode.includes(key))}
          options={Object.entries(modes).map(([value, label]) => ({ value, label }))}
          onValueChange={(values) => update("mode", Object.keys(modes).filter((key) => values.includes(key)).join(","))}
        />
      )}
    </>
  )
}
