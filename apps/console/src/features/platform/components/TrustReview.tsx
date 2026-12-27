/**
 * The facts behind an install: where it runs, what it takes from the server and who signed it. The signed publisher
 * claims stay apart from the limits the host enforces.
 * @stability unstable
 * @since 0.0.1
 */
import type { Review } from "@envoyos/protocol/Agent"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import type { ReactNode } from "react"

type Plan = typeof Review.Type

const mebibyte = 1_048_576

function network(origins?: ReadonlyArray<string>) {
  if (!origins) return "Any address. The publisher listed none."
  if (!origins.length) return "Only your own server"

  return origins.join(", ") + ". It can also reach other addresses."
}

const range = ({ min, max }: Plan["schema"]) => min === max ? String(min) : min + " to " + max

function dataNote(plan: Plan) {
  if (plan.connections === 0) return "None. Uninstalling takes the site offline."
  if (plan.reinstall) return "Uses the data you kept."
  if (plan.update) return "Copied before the update. If the update fails, the copy comes back."

  return "Its own database. Uninstalling keeps it until you delete it."
}

/**
 * The details of an install plan.
 * @internal
 */
export function TrustReview({ plan }: { plan: Plan }) {
  const format = useFormat()

  const site = plan.connections === 0
  const removed = plan.previous.filter((name) => !plan.grants.includes(name))
  const publishers = new Map(plan.uses.map((use) => [use.providerName, use]))
  const schema = plan.previousSchema && range(plan.previousSchema) !== range(plan.schema)
    ? range(plan.previousSchema) + " to " + range(plan.schema)
    : undefined
  const facts: ReadonlyArray<readonly [string, ReactNode]> = [
    ["Address", new URL(plan.origin).host],
    ["Version", plan.version],
    ["Data", dataNote(plan)],
    [
      "Disk space",
      format.bytes(plan.requiredDiskMiB * mebibyte) + " needed, " + format.bytes(plan.freeDiskMiB * mebibyte) + " free"
    ],
    ["Limits", site ? undefined : plan.cpu + " CPU, " + format.bytes(plan.memoryMiB * mebibyte) + " memory"],
    [
      "Connections",
      site || plan.connections === undefined ? undefined : plan.connections + " to the database, " + plan.minimumPool +
        " needed"
    ],
    ["Internet", site ? undefined : network(plan.outbound)],
    [
      "Internet before",
      plan.update && network(plan.previousOutbound) !== network(plan.outbound)
        ? network(plan.previousOutbound)
        : undefined
    ],
    ["Also uses", plan.resources.join(", ")],
    ["Data format", plan.update ? schema : undefined],
    ["No longer asks for", plan.update ? removed.join(", ") : undefined],
    ["Permission names", [...plan.required, ...plan.optional].join(", ")],
    ["Publisher", <Identifier key="publisher" value={plan.publisher} />],
    ["Release", <Identifier key="release" value={plan.digest} />],
    ["Image", plan.image]
  ]

  return (
    <section aria-label="Installation details" className="grid min-w-0 gap-3 text-xs wrap-anywhere">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-fg-muted">
        {facts.map(([label, value]) =>
          value
            ? (
              <div key={label} className="contents">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            )
            : null
        )}
        {[...publishers].map(([name, { publisher, previousPublisher }]) => (
          <div key={name} className="contents">
            <dt>{name}</dt>
            <dd>
              {publisher ? "Publisher " + publisher : "Not installed yet"}
              {previousPublisher && (
                <span role="note" className="block text-warning-fg">
                  The publisher changed from {previousPublisher}
                </span>
              )}
            </dd>
          </div>
        ))}
        {plan.requests.map((request) => (
          <div key={request.id} className="contents">
            <dt>{request.callerName}</dt>
            <dd>Publisher {request.callerPublisher}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
