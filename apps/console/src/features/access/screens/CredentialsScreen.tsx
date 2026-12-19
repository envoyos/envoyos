/**
 * Identify a credential by its provider, usage and rotation history.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowUpRightIcon, ClockIcon, KeyRoundIcon, LinkIcon, RotateCwIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { ProviderMark } from "@envoyos/ui/provider-mark"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, humanize, title } from "../../../lib/records.ts"
import { AccessList } from "../components/AccessList.tsx"

/**
 * List references to each credential without reading secret values.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CredentialsScreen() {
  const { rows, href } = useScreen()
  const items = rows.map((row) => ({
    ...row,
    lastUse: row.lastUsedAt,
    created: row.createdAt,
    dependents: Array.isArray(row.dependents) ? row.dependents.join(", ") || "None" : undefined,
    references: Array.isArray(row.dependents) ? row.dependents : []
  }))

  return (
    <AccessList
      label="Saved credentials"
      rows={items}
      group={(row) => row.suspended ? "Suspended" : "Active"}
      toolbar={
        <a className="focus-ring inline-flex items-center gap-1 hover:text-ink" href={href("accounts")}>
          Connected accounts <ArrowUpRightIcon size={14} />
        </a>
      }
    >
      {(row) => (
        <article className="grid gap-4 p-4 @min-[640px]:p-5">
          <header className="flex flex-wrap items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl border border-hairline bg-panel shadow-sm">
              <ProviderMark provider={title(row)} />
            </span>
            <div className="mr-auto grid gap-1">
              <h3 className="font-medium text-ink">{title(row)}</h3>
              <span className="text-xs text-fg-muted">
                {row.purpose === "OAuth" ? "OAuth" : humanize(String(row.purpose))}
              </span>
            </div>
            <span className="text-xs">
              <StatusValue name={row.suspended ? "Suspended" : "Active"} />
            </span>
            {typeof row.id === "string" && (
              <span className="min-w-0 text-fg-muted">
                <Identifier value={row.id} />
              </span>
            )}
          </header>
          <dl className="grid gap-4 rounded-lg bg-panel/60 p-4 @min-[610px]:grid-cols-3">
            {([
              ["Created", KeyRoundIcon, display("created", row.created)],
              ["Last rotated", RotateCwIcon, row.rotatedAt ? display("rotatedAt", row.rotatedAt) : "Never"],
              ["Last used", ClockIcon, row.lastUse ? display("lastUse", row.lastUse) : "Never"]
            ] as const).map(([label, Icon, value]) => (
              <div className="grid gap-1.5" key={label}>
                <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <Icon size={14} />
                  {label}
                </dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="mr-1 inline-flex items-center gap-1.5 text-fg-muted">
              <LinkIcon size={14} />Used by
            </span>
            {Array.isArray(row.references) && row.references.length
              ? row.references.map((name, index) => (
                <span className="rounded-md border border-hairline px-2 py-1" key={index}>{String(name)}</span>
              ))
              : "No linked services"}
            <span className="ml-auto text-fg-muted">Version {String(row.version)}</span>
          </div>
        </article>
      )}
    </AccessList>
  )
}
