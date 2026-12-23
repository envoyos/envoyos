/**
 * Keep the signed publisher claims separate from restrictions enforced by the managed host.
 * @stability unstable
 * @since 0.0.1
 */
import type { Review } from "@envoyos/protocol/Agent"
import { useFormat } from "@envoyos/ui/format-provider"

import { linkLabel } from "./AppLinks.tsx"
import { Readings } from "./Readings.tsx"

function schema(range: typeof Review.Type["schema"]) {
  return range.min === range.max ? String(range.min) : range.min + "–" + range.max
}

function destinations(origins?: ReadonlyArray<string>) {
  if (!origins) return "Unrestricted outbound network. The publisher listed no destinations."
  if (!origins.length) return "Private networks only. No outbound network attached."
  return "Publisher expects " + origins.join(", ") + ". The container can also reach other destinations."
}

type Use = typeof Review.Type["uses"][number]

function stateOf(use: Use) {
  if (!use.selected) return "Not requested"
  if (!use.available) return "Waits until you install " + use.providerName
  if (use.approval === "always") return "Asks you each time"

  if (use.mode === "paused") return "Paused"

  return use.mode === "ask" ? "Asks you each time" : "Allowed"
}

/**
 * What a link may do, in words: whether it changes data and whether the provider asks the owner on every call.
 * @internal
 */
export function linkTerms(link: { readonly risk?: "read" | "write"; readonly approval?: "always" }) {
  return [
    link.risk === "write" ? "Changes data" : link.risk === "read" ? "Reads data" : undefined,
    link.approval === "always" ? "Asks you each time" : undefined
  ].filter((term) => term !== undefined).join(". ")
}

function UsesOtherApps({ plan }: { plan: typeof Review.Type }) {
  const providers = [...new Set(plan.uses.map((use) => use.provider))]
  if (!providers.length) return null

  return (
    <section aria-label="Uses other apps" className="grid gap-2 rounded-md bg-field p-3">
      <strong>Uses other apps</strong>
      {providers.map((provider) => {
        const uses = plan.uses.filter((use) => use.provider === provider)
        const publisher = uses.find((use) => use.publisher)?.publisher
        const previous = uses.find((use) => use.previousPublisher)?.previousPublisher

        return (
          <div key={provider} className="grid gap-1">
            <span className="font-medium">{uses[0]?.providerName}</span>
            <span className="font-mono text-xs text-fg-muted">
              {publisher ? "Publisher " + publisher : "Publisher unknown until it is installed"}
            </span>
            {previous && (
              <span role="note" className="text-xs text-warning-fg">
                The publisher changed from {previous}. These connections wait until you confirm them.
              </span>
            )}
            {[...new Set(uses.map((use) => use.purpose))].map((purpose) => (
              <span key={purpose} className="text-xs text-fg-muted">{purpose}</span>
            ))}
            <ul className="grid gap-1">
              {uses.map((use) => (
                <li key={use.kind + use.name + use.version} className="flex flex-wrap justify-between gap-x-3">
                  <span>
                    {linkLabel(use)}
                    {!use.required && " (optional)"}
                    {linkTerms(use) && <span className="block text-xs text-fg-muted">{linkTerms(use)}</span>}
                  </span>
                  <span className="text-fg-muted">{stateOf(use)}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function Requests({ plan }: { plan: typeof Review.Type }) {
  if (!plan.requests.length && !plan.warnings.length) return null

  return (
    <section aria-label={"Other apps that use " + plan.name} className="grid gap-2 rounded-md bg-field p-3">
      <strong>Other apps that use {plan.name}</strong>
      <ul className="grid gap-1">
        {plan.requests.map((request) => (
          <li key={request.id} className="flex flex-wrap justify-between gap-x-3">
            <span>
              {request.callerName} wants to use {plan.name}: {linkLabel(request).toLowerCase()}
              <span className="block text-xs text-fg-muted">{request.purpose}</span>
              {linkTerms(request) && <span className="block text-xs text-fg-muted">{linkTerms(request)}</span>}
              <span className="block font-mono text-xs text-fg-muted">Publisher {request.callerPublisher}</span>
            </span>
            <span className="text-fg-muted">
              {!request.confirmable
                ? "Not offered by this release"
                : plan.confirm.includes(request.id)
                ? "Confirmed"
                : "Not confirmed"}
            </span>
          </li>
        ))}
      </ul>
      {plan.warnings.map((warning) => <p key={warning} className="text-warning-fg">{warning}</p>)}
    </section>
  )
}

/**
 * Shows an install plan's signed publisher claims apart from the limits the managed host enforces.
 * @internal
 */
export function TrustReview({ plan }: { plan: typeof Review.Type }) {
  const format = useFormat()

  const added = plan.grants.filter((permission) => !plan.previous.includes(permission))
  const removed = plan.previous.filter((permission) => !plan.grants.includes(permission))
  const site = plan.connections === 0

  return (
    <section aria-label="Installation details" className="grid min-w-0 gap-3 wrap-anywhere">
      <p className="font-medium">{plan.origin}</p>
      <p>
        {plan.route === "managed"
          ? "DNS checked. EnvoyOS will request a certificate and verify HTTPS before installation."
          : "HTTPS verified. This address reaches your EnvoyOS host."}
      </p>
      <p>
        {format.bytes(plan.freeDiskMiB * 1048576)} free on PostgreSQL, {format.bytes(plan.requiredDiskMiB * 1048576)}
        {" "}
        required
      </p>
      {site ?
        (
          <p>
            Public static files. Anyone can read this site. No app process, private API or database. Removal takes the
            site offline.
          </p>
        ) :
        (
          <>
            <Readings
              items={[
                ["CPU", plan.cpu],
                ["Memory", format.bytes(plan.memoryMiB * 1048576)],
                ["Processes", 128],
                ["Connections", plan.connections],
                ["Minimum connections", plan.minimumPool],
                ["Recommended", plan.recommendedPool]
              ]}
            />
            <p>
              {plan.reinstall ? "Reuses the retained database." : "Private app database on shared PostgreSQL."}{" "}
              Uninstall keeps the database. Permanent deletion removes it. External files are separate.
            </p>
            <p>
              Database schema {plan.previousSchema && schema(plan.previousSchema) !== schema(plan.schema)
                ? schema(plan.previousSchema) + " → " :
                ""}
              {schema(plan.schema)}
            </p>
            {plan.update && (
              <p>
                The host verifies a database copy before migration. If startup fails, it restores the previous database
                and release. External writes cannot be undone.
              </p>
            )}
            {!!plan.resources.length && (
              <p>
                <span className="block font-medium">App resources</span>
                {plan.resources.join(", ")}
              </p>
            )}
            <p>{destinations(plan.outbound)}</p>
            {plan.update && destinations(plan.previousOutbound) !== destinations(plan.outbound) && (
              <p className="text-warning-fg">
                <span className="block font-medium">Previous network access</span>
                {destinations(plan.previousOutbound)}
              </p>
            )}
            <p>
              Only install code you trust with this app’s data and settings. The signature verifies who signed the
              release.
            </p>
          </>
        )}
      <UsesOtherApps plan={plan} />
      <Requests plan={plan} />
      {plan.update && (
        <div className="grid gap-1 rounded-md bg-field p-3">
          <strong>Changes to approved permissions</strong>
          <Readings
            items={[
              ["Added", added.join(", ") || "None"],
              ["Removed", removed.join(", ") || "None"],
              ["Unchanged", plan.previous.filter((item) => plan.grants.includes(item)).join(", ") || "None"]
            ]}
          />
        </div>
      )}
      <details open={!plan.official}>
        <summary className="cursor-pointer">Signature and image</summary>
        <div className="grid gap-1 pt-2 font-mono text-xs text-fg-muted">
          <p>Publisher {plan.publisher}</p>
          <p>Release SHA-256 {plan.digest}</p>
          <p>{plan.image}</p>
        </div>
      </details>
    </section>
  )
}
