/**
 * Selection uses stable grant IDs even when account labels are identical.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

/**
 * Show these fields before sending confirmation to the server.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Choice {
  readonly id: string
  readonly label: string
  readonly app: string
  readonly target: string
  readonly environment: string
  readonly scopes: ReadonlyArray<string>
  readonly expires: number
  readonly revoked: boolean
}

/**
 * Recheck the selection at confirmation. A revoked grant never selects a fallback.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useChoice(options: ReadonlyArray<Choice>) {
  const [id, select] = useState("")
  const current = () => options.find((entry) => entry.id === id && !entry.revoked && entry.expires > Date.now())

  return { select, selected: current(), confirm: current }
}

/**
 * Persist presentation choices on the current origin only.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function usePreference(key: string, fallback: string) {
  const slot = "envoyos.preference." + key
  const [value, set] = useState(() => localStorage.getItem(slot) ?? fallback)

  return [value, (next: string) => {
    localStorage.setItem(slot, next)
    set(next)
  }] as const
}
