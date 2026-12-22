/**
 * Keep the signed publisher claims separate from restrictions enforced by the managed host.
 * @stability unstable
 * @since 0.0.1
 */
import type { Review } from "@envoyos/protocol/Agent"
import { useFormat } from "@envoyos/ui/format-provider"

import { Readings } from "./Readings.tsx"

function schema(range: typeof Review.Type["schema"]) {
  return range.min === range.max ? String(range.min) : range.min + "–" + range.max
}

function destinations(origins?: ReadonlyArray<string>) {
  if (!origins) return "Unrestricted outbound network. The publisher listed no destinations."
  if (!origins.length) return "Private networks only. No outbound network attached."
  return "Publisher expects " + origins.join(", ") + ". The container can also reach other destinations."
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
