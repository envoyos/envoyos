/**
 * Each backup repository's checks, sizes and the next step when a check did not pass.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { Readings } from "../../platform/components/Readings.tsx"
import { backupOutcomeKinds, recoveryReports } from "../model/backupReports.ts"

/**
 * The reports of one recovery summary, or a note before the first snapshot.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupReports({ summary }: { summary: Readonly<Record<string, number>> }) {
  const format = useFormat()
  const { href } = useScreen()
  const external = recoveryReports(summary)

  return (
    <section className="grid gap-3 px-3 py-4 @min-[720px]:px-[22px]">
      {external.length === 0 && (
        <p className="text-fg-muted">
          No backup reports yet. Each repository appears here after its first scheduled snapshot.
        </p>
      )}
      {external.map((
        {
          name,
          checks,
          databases,
          inventory,
          remote,
          replicated,
          oldest,
          size,
          gap,
          expected,
          copied,
          listed,
          objectBytes,
          pointBytes,
          duration,
          action,
          services
        }
      ) => (
        <section key={name} className="grid gap-3 rounded-lg border border-hairline p-4">
          <h3 className="font-medium wrap-anywhere" title={name}>
            {humanize(name)} <span className="ml-2 text-xs text-fg-muted">PostgreSQL</span>
          </h3>
          <dl className="grid gap-3 @min-[610px]:grid-cols-3">
            {checks.map(({ label, at, last, passed, outcome, earlier }) => (
              <div key={label} className="grid gap-1">
                <dt className="text-xs text-fg-muted">{label}</dt>
                <dd>
                  <StatusValue name={outcome} kind={backupOutcomeKinds[outcome]} />
                </dd>
                <dd className="text-xs text-fg-muted">
                  {at > 0 ? display("started", at, format) : ""}
                  {!passed && last > 0 && (
                    <span className="block">Last passed on {display("started", last, format)}</span>
                  )}
                  {earlier && <span className="block">Earlier snapshot</span>}
                </dd>
              </div>
            ))}
          </dl>
          {action && (
            <p className="text-sm text-warning-fg">
              {action}
              {services && (
                <>
                  {" "}
                  <a className="underline" href={href("services")}>Open Services</a>
                </>
              )}
            </p>
          )}
          {expected >= 0 && (
            <div className="border-t border-hairline pt-1">
              <Readings
                items={[
                  ["Files copied", Number.isFinite(copied) ? copied + " of " + expected : "Unknown"],
                  ["File size", Number.isFinite(objectBytes) ? format.bytes(objectBytes) : "Unknown"],
                  ["File inventory", listed ? "Included" : "Missing"],
                  ["Changes since snapshot", format.duration(gap * 1000)],
                  ["Local database copies", Number.isFinite(pointBytes) ? format.bytes(pointBytes) : "Unknown"],
                  ["Last test restore", format.duration(duration * 1000)]
                ]}
              />
              {duration >= 0 && <p className="text-xs text-fg-muted">Restore time excludes host setup.</p>}
            </div>
          )}
          {inventory > 0 && (
            <div className="grid gap-2 border-t border-hairline pt-3 text-sm">
              <p>{format.bytes(size)} in encrypted backups on {remote ? "S3-compatible storage" : "local disk"}.</p>
              {oldest > 0 && (
                <p>
                  Oldest off-site snapshot from{" "}
                  {display("started", oldest, format)}. Recovery requires its matching kit.
                </p>
              )}
              {!remote && !replicated && checks.some((check) => check.kind === "replica") && (
                <p className="text-warning-fg">
                  The latest off-site copy is unverified. Losing this host could cost you data.
                </p>
              )}
              <p className="text-xs text-fg-muted">Database usage at {display("started", inventory, format)}</p>
              {databases.map((database) => (
                <div key={database.database} className="flex flex-wrap justify-between gap-2 tabular-nums">
                  <span className="mr-auto wrap-anywhere">{database.database}</span>
                  <span>{format.bytes(database.bytes)}</span>
                  <span className="min-w-24 text-right">
                    {database.connections} {database.connections === 1 ? "connection" : "connections"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
      {external.length > 0 && (
        <p className="text-xs text-fg-muted">
          Keep the matching kit off this host. Test sign-in, guest access and delivery separately before reopening the
          installation.
        </p>
      )}
    </section>
  )
}
