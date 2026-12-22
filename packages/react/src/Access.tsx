/**
 * Selection uses stable grant IDs even when account labels are identical.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

export { usePreference } from "./Preferences.tsx"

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
 * Bind external processing consent to the current draft and consume it for a single request.
 * The gateway independently validates the owner's provider grant.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useDisclosure(revision: string) {
  const [approved, setApproved] = useState<string>()
  const allowed = approved === revision

  return {
    allowed,
    toggle: () => setApproved(allowed ? undefined : revision),
    consume: () => {
      setApproved(undefined)
      return allowed ? "confidential" as const : "private" as const
    }
  }
}
