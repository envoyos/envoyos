import { liveReactivityKey, modelsReactivityKey, settingsReactivityKey, TideApiClient } from "../lib/api/client.ts"

/** The server's models now: on or off, spend against the caps, and each job's state (Home's meter, Settings → AI). */
export const modelsStatusAtom = TideApiClient.query("models", "status", {
  reactivityKeys: [modelsReactivityKey, settingsReactivityKey, liveReactivityKey]
})
