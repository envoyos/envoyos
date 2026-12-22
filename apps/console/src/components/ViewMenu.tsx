/**
 * How filter values read in menus, chips and lists, so each field looks the same everywhere.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppLabel, appName } from "@envoyos/react-host/AppLabel"
import type { MenuOption } from "@envoyos/ui/filter-menu"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { use, useCallback } from "react"

import { humanize } from "../lib/humanize.ts"
import { providerLabel } from "../lib/providers.ts"
import { statusLabel, StatusValue } from "./Status.tsx"

const statusFields = ["Status", "Priority", "Level"]
const categoryFields = ["Access", "Risk", "Role", "Kind", "Category", "Audience", "Decision", "Section"]

/**
 * The column a filter value belongs to. Its ID says which provider names a `Provider` column reads.
 * @internal
 */
export interface FilterField {
  readonly id: string
  readonly label: string
}

// `accountProvider` reads the account names; every other provider column names an AI model provider.
const providerKind = (field: FilterField) => field.id === "accountProvider" ? "account" : "model"

function useFilterText() {
  const apps = use(AppIdentities)

  return useCallback((field: FilterField, value: string) => {
    const { label } = field
    if (statusFields.includes(label)) return statusLabel(value)
    if (label === "Application") return apps.get(value)?.name ?? appName(value)
    if (label === "Provider") return providerLabel(providerKind(field), value)

    return categoryFields.includes(label) ? humanize(value) : value
  }, [apps])
}

/**
 * The words a filter value reads as, so a menu's options, its trigger and its accessible name agree.
 * @internal
 */
export function useFilterOptions(field: FilterField) {
  const text = useFilterText()

  return useCallback(
    (values: ReadonlyArray<string>): ReadonlyArray<MenuOption> =>
      values.map((value) => ({ value, label: text(field, value) })),
    [field, text]
  )
}

/**
 * One filter value as lists show it: a status mark, an app, a provider or plain text. Empty values render nothing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilterValue({ field, value }: { field: FilterField; value: string }) {
  const text = useFilterText()
  if (!value) return null
  if (statusFields.includes(field.label)) return <StatusValue name={value} />
  if (field.label === "Application") return <AppLabel app={value} />
  if (field.label === "Provider") {
    return (
      <>
        <span className="shrink-0 [&>*]:size-3.5">
          <ProviderMark provider={value} />
        </span>
        <span className="capitalize">{text(field, value)}</span>
      </>
    )
  }

  return <span className="truncate">{text(field, value)}</span>
}

/**
 * Draws each option of a filter on `field` the way lists draw that field.
 * @internal
 */
export const renderFilterOption = (field: FilterField) => (option: MenuOption) => (
  <FilterValue field={field} value={option.value} />
)
