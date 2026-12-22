/**
 * Review of the request bound to a pairing code.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { PairingRequest } from "@envoyos/protocol/IdentityDevices"
import { Alert } from "@envoyos/ui/alert"
import { useFormat } from "@envoyos/ui/format-provider"
import type { ReactNode } from "react"

// Names people know for the device kinds, actions and apps a request carries. Anything else shows as sent.
const labels: Readonly<Record<string, string>> = {
  terminal: "Command line",
  app: "App client",
  browser: "Browser",
  inspect: "View only",
  system: "System settings"
}

const labelOf = (value: string) => labels[value] ?? value

/**
 * Every detail the owner approves: the full resource identifier and the granted actions, even on narrow screens,
 * with a warning to approve only a pairing they started. An installed app's client shows the app's name and the label
 * of each scope it asks for instead. The panel loads it once a code opens a request.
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
  const format = useFormat()
  const { application } = request
  const fields: ReadonlyArray<readonly [string, ReactNode]> = [
    ["Code", code],
    ["Name", request.label],
    ["Type", labelOf(request.kind)],
    ["Environment", environment],
    ["Pair before", format.dateTime(request.pairUntil)],
    ["Application", application?.name ?? labelOf(request.app)],
    ...(application
      ? [
        [
          "Access",
          <ul key="scopes">
            {application.scopes.map((scope) => (
              <li key={scope.name}>{scope.label + (scope.risk === "write" ? ". It can change your data." : ".")}</li>
            ))}
          </ul>
        ] as const
      ]
      : [
        ["Actions", request.actions.map(labelOf).join(", ")] as const,
        ["Resource", request.resource ?? "All permitted resources"] as const
      ]),
    ...(request.kind === "terminal"
      ? [
        [
          "Access",
          "Read operational logs, jobs, backup status, machines, applications and grants for 30 days."
        ] as const
      ]
      : [])
  ]

  return (
    <>
      <dl id="request">
        {fields.map(([term, description]) => [<dt key={term + ":term"}>{term}</dt>, <dd key={term}>{description}</dd>])}
      </dl>
      <Alert tone="warning">Approve only if you started this pairing.</Alert>
    </>
  )
}
