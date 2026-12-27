/**
 * The owner's switches that stop one part of an app at once, whatever its permissions say.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { setCapability } from "../atoms/workloads.ts"
import type { Workload } from "../model/workload.ts"

const parts = [
  ["storage", "Save new files", undefined],
  ["mcp", "Answer AI clients", "Such as Claude or Codex, when you connect them"],
  ["search", "Show in search", undefined],
  ["apps", "Work with other apps", "Calls and updates, both ways"]
] as const

/**
 * One switch per part the app has. An app without any shows nothing.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppSwitches({ app, workload }: { app: string; workload: Workload }) {
  const { notify } = useScreen()
  const write = useWrite(setCapability(app))

  const items = parts.filter(([key]) => workload.capabilities.includes(key))
  if (!items.length) return null

  return (
    <SettingsList title="Quick stops" description="Turn a part off and it stops at once.">
      {items.map(([key, label, hint]) => (
        <SettingsRow key={key} title={label} hint={hint}>
          <Switch
            aria-label={label}
            disabled={write.pending}
            checked={!workload.blocked.includes(key)}
            onCheckedChange={(checked) =>
              void write.submit({ capability: key, blocked: !checked }).then((exit) => {
                if (exit._tag === "Success") notify(label + (checked ? " is on" : " is off"))
              })}
          />
        </SettingsRow>
      ))}
      {write.message() && <p role="alert" className="px-4 py-2.5 text-xs text-danger-fg">{write.message()}</p>}
    </SettingsList>
  )
}
