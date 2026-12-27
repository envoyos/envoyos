/**
 * One kind of history and how long it is kept.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionStatus } from "@envoyos/api/Workspace"
import type { RetentionCategory } from "@envoyos/protocol/Retention"
import { AutomationIcon, PulseIcon, ReceiptIcon, SparklesIcon, type SystemIcon, Trash2Icon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import { categoryHints, categoryNames, targetNames } from "../model/retention.ts"

const icons: Record<RetentionCategory, SystemIcon> = {
  activity: PulseIcon,
  runs: AutomationIcon,
  usage: SparklesIcon,
  audit: ReceiptIcon,
  files: Trash2Icon
}

const list = (runs: ReadonlyArray<{ readonly target: string }>) =>
  runs.map(({ target }) => targetNames[target] ?? target).join(", ")

/**
 * The row's icon, name and hint around its control. A cleanup that failed or did not finish shows under the hint.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RetentionRow({ category, runs, field, children }: {
  category: RetentionCategory
  runs: (typeof RetentionStatus.Type)["runs"]
  /** The ID of the number field the name labels. */
  field: string
  children: ReactNode
}) {
  const Icon = icons[category]
  const own = runs.filter((run) => run.category === category)
  const failed = own.filter((run) => run.failure !== null)
  const unfinished = own.filter((run) => run.failure === null && !run.complete)

  return (
    <SettingsRow
      icon={<Icon />}
      title={<label htmlFor={field}>{categoryNames[category]}</label>}
      hint={
        <span className="grid gap-0.5">
          <span>{categoryHints[category]}</span>
          {failed.length > 0 && <span className="text-danger-fg">Last cleanup failed for {list(failed)}</span>}
          {unfinished.length > 0 && <span>More to remove next hour: {list(unfinished)}</span>}
        </span>
      }
    >
      {children}
    </SettingsRow>
  )
}
