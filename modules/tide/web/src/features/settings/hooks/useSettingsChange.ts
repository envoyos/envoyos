import { useAtomSet } from "@effect/atom-react/Hooks"
import {
  type AgentSettings,
  type ModelSettings,
  type NotificationSettings,
  type QuietHours,
  Settings,
  type SpendSettings
} from "@envoyos/tide-domain/settings/Settings"
import { toast } from "@envoyos/tide-ui/toast"
import * as Exit from "effect/Exit"
import { useCallback, useState } from "react"
import { updateSettingsAtom } from "../../../atoms/settings.ts"
import { settingsReactivityKey } from "../../../lib/api/client.ts"

/**
 * A change to the settings: any of the time zone, quiet hours, notifications (given whole), capture retention, the
 * agent's settings, the models' switches or their caps (each given whole).
 */
export interface SettingsChange {
  readonly timeZone?: string
  readonly agent?: AgentSettings
  readonly models?: ModelSettings
  readonly spend?: SpendSettings
  readonly quietHours?: QuietHours | null
  readonly notifications?: NotificationSettings
  readonly captureRetentionDays?: number | null
}

/**
 * The user's `saved` settings with a way to change them that shows at once: the change is laid over what the server
 * said until it answers, and taken back (with a toast) if it refuses.
 */
export function useSettingsChange(saved: Settings): {
  readonly settings: Settings
  readonly change: (change: SettingsChange) => Promise<boolean>
} {
  const update = useAtomSet(updateSettingsAtom, { mode: "promiseExit" })
  const [pending, setPending] = useState<SettingsChange | null>(null)

  const change = useCallback(async (next: SettingsChange) => {
    setPending((before) => ({ ...before, ...next }))
    const exit = await update({ payload: next, reactivityKeys: [settingsReactivityKey] })
    setPending(null)
    if (Exit.isSuccess(exit)) return true
    toast.error({ title: "That wasn't saved", description: "Try again in a moment." })
    return false
  }, [update])

  const settings = pending === null ? saved : new Settings({ ...saved, ...pending })
  return { settings, change }
}
