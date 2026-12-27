/**
 * The few facts an owner looks for on an app's page.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { useFormat } from "@envoyos/ui/format-provider"
import type { ReactNode } from "react"

import type { ListedApplication } from "../model/application.ts"
import type { Workload } from "../model/workload.ts"
import { ApplicationVersion } from "./RecordLabels.tsx"

/**
 * The app's version, use and size in one row. A fact nobody reported has no cell.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppFacts({ app, managed, workload }: {
  app: ListedApplication
  managed: typeof Managed.Type | undefined
  workload: Workload | undefined
}) {
  const format = useFormat()
  const used = workload && workload.storage.stored + workload.storage.reserved
  const facts: ReadonlyArray<readonly [string, ReactNode]> = [
    ["Version", app.version && <ApplicationVersion row={app} />],
    ["Last used", app.installation && (app.lastUsed ? format.when(app.lastUsed, Date.now()) : "Not yet")],
    ["Files", used !== undefined && format.bytes(used)],
    ["Data", managed && !managed.static && format.bytes(managed.databaseBytes)],
    ["Memory", managed?.running && managed.memory.split(" / ")[0]?.replace(/([a-z])i?B$/i, " $1B")]
  ]
  const shown = facts.filter(([, value]) => value)
  if (!shown.length) return null

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-hairline p-4 @min-[640px]:flex @min-[640px]:justify-between">
      {shown.map(([label, value]) => (
        <div key={label} className="grid min-w-0 content-start gap-1">
          <dt className="text-xs text-fg-muted">{label}</dt>
          <dd className="font-medium text-ink tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
