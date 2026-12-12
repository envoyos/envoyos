import { liveReactivityKey, settingsReactivityKey, TideApiClient } from "../lib/api/client.ts"

/** The user's time zone, quiet hours and notification settings. */
export const settingsAtom = TideApiClient.query("settings", "get", {
  reactivityKeys: [settingsReactivityKey, liveReactivityKey]
})

/** Changes settings; pass `reactivityKeys: [settingsReactivityKey]` so every screen reads them again. */
export const updateSettingsAtom = TideApiClient.mutation("settings", "update")
