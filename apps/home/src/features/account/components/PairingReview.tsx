/**
 * Review of the request bound to a pairing code.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { PairingRequest } from "@envoyos/protocol/IdentityDevices"

/**
 * Every detail the owner approves: the full resource identifier and the granted actions, even on narrow screens.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PairingReview({ code, environment, request }: {
  readonly code: string
  readonly environment: string
  readonly request: typeof PairingRequest.Type
}) {
  const fields = [
    ["Code", code],
    ["Name", request.label],
    ["Type", request.kind],
    ["Environment", environment],
    ["Pair before", new Date(request.pairUntil).toLocaleString()],
    ["Application", request.app],
    ["Actions", request.actions.join(", ")],
    ["Resource", request.resource ?? "All permitted resources"],
    ...(request.kind === "terminal"
      ? [["Access", "Read operational logs, jobs, backup status, machines, applications and grants for 30 days."]]
      : [])
  ]

  return (
    <dl id="request">
      {fields.map(([term, description]) => [<dt key={term + ":term"}>{term}</dt>, <dd key={term}>{description}</dd>])}
    </dl>
  )
}
