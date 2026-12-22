import { AppIdentities, AppLabel, appName } from "@envoyos/react-host/AppLabel"
import type { MenuOption } from "@envoyos/ui/filter-menu"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { use, useCallback } from "react"

import { providerLabel } from "../features/connections/model/accountProviders.ts"
import { providerName } from "../features/intelligence/model/providerName.ts"
import { useScreen } from "../hooks/useScreen.ts"
import { humanize } from "../lib/humanize.ts"
import { statusLabel, StatusValue } from "./Status.tsx"

const statusFields = ["Status", "Priority", "Level"]
const categoryFields = ["Access", "Risk", "Role", "Kind", "Category", "Audience", "Decision", "Section"]
const accountPages = ["accounts", "integrations", "bindings", "executions", "webhooks"]

function useFilterText() {
  const { view } = useScreen()
  const apps = use(AppIdentities)

  return useCallback((label: string, value: string) => {
    if (statusFields.includes(label)) return statusLabel(value)
    if (label === "Application") return apps.get(value)?.name ?? appName(value)
    if (label === "Provider") return accountPages.includes(view.page) ? providerLabel(value) : providerName(value)
    return categoryFields.includes(label) ? humanize(value) : value
  }, [apps, view.page])
}

/**
 * The words a filter value reads as, so a menu's options, its trigger and its accessible name agree.
 * @internal
 */
export function useFilterOptions(label: string) {
  const text = useFilterText()

  return useCallback(
    (values: ReadonlyArray<string>): ReadonlyArray<MenuOption> =>
      values.map((value) => ({ value, label: text(label, value) })),
    [label, text]
  )
}

export function FilterValue({ label, value }: { label: string; value: string }) {
  const text = useFilterText()
  if (!value) return null
  if (statusFields.includes(label)) return <StatusValue name={value} />
  if (label === "Application") return <AppLabel app={value} />
  if (label === "Provider") {
    return (
      <>
        <span className="shrink-0 [&>*]:size-3.5">
          <ProviderMark provider={value} />
        </span>
        <span className="capitalize">{text(label, value)}</span>
      </>
    )
  }
  return <span className="truncate">{text(label, value)}</span>
}

/**
 * Draws each option of a filter on `label` the way lists draw that field.
 * @internal
 */
export const renderFilterOption = (label: string) => (option: MenuOption) => (
  <FilterValue label={label} value={option.value} />
)
