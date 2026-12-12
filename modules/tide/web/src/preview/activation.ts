import { type ScenarioId, scenarioOf } from "./world/cast.ts"

const KEY = "tide:preview"

/** The scenario this tab previews, or `null` when it talks to the real server. */
export const previewScenario = (): ScenarioId | null => {
  const asked = new URLSearchParams(window.location.search).get("preview")
  if (asked === "off") {
    sessionStorage.removeItem(KEY)
    return null
  }
  const kept = sessionStorage.getItem(KEY)
  if (asked === null && kept === null) return null

  const scenario = scenarioOf(asked ?? kept!)
  // Another scenario starts fresh: the changes saved were made to the one before (or to one since removed).
  if (kept !== scenario) sessionStorage.removeItem(`${KEY}:actions`)
  sessionStorage.setItem(KEY, scenario)
  return scenario
}

/** Switches the tab to another scenario (or off) and starts it fresh. */
export const switchPreview = (scenario: ScenarioId | null) => {
  if (scenario === null) sessionStorage.removeItem(KEY)
  else sessionStorage.setItem(KEY, scenario)
  sessionStorage.removeItem(`${KEY}:actions`)
  const url = new URL(window.location.href)
  url.searchParams.delete("preview")
  window.location.assign(url.toString())
}
