/**
 * `pnpm dev --link-all`: grant every use one local app declares of another, in the development overlay only. The
 * installer never offers this. There, only the owner's review or the Console app page grants a link.
 * @stability unstable
 * @since 0.0.1
 */
import { capabilities, contract, declared, offers } from "@envoyos/applications/Uses"

import type { LocalApp } from "./Applications.ts"

/**
 * One granted link between two local apps, pinned to the local publisher and the provider's current contract.
 * @internal
 */
export interface LocalLink {
  readonly caller: string
  readonly provider: string
  readonly kind: "operation" | "events" | "search" | "references" | "files"
  readonly name: string
  readonly version: number
  readonly contract: string | null
}

/**
 * Every use a local app declares that another local app offers, and the capabilities each caller needs for them. A use
 * of an app outside this run stays ungranted, and so does a use the provider's release does not offer.
 * @internal
 */
export const localLinks = (apps: ReadonlyArray<Pick<LocalApp, "id" | "slug" | "release">>) => {
  const providers = new Map(apps.map((app) => [app.slug, app.release.manifest]))
  const links: Array<LocalLink> = []
  const grants = new Map<string, ReadonlyArray<string>>()

  for (const { id, release } of apps) {
    // The manifest already declares each capability its uses need, so every one here is grantable.
    const needed = new Set(release.manifest.capabilities.required)

    for (const { link } of declared(release.manifest)) {
      const provider = providers.get(link.provider)
      if (!provider || !offers(provider, link)) continue

      needed.add(capabilities[link.kind])
      links.push({ caller: id, ...link, contract: contract(provider, link) })
    }

    grants.set(id, [...needed].sort())
  }

  return { links, grants }
}

const literal = (value: string | null) => value === null ? "NULL" : "'" + value.replaceAll("'", "''") + "'"

/**
 * SQL that grants `links`, keeping a mode the owner changed. Run it after the local installations exist.
 * @internal
 */
export const grantStatements = (links: ReadonlyArray<LocalLink>) =>
  links.map((link) => `INSERT INTO core.app_links AS current
(caller, provider, publisher, kind, name, version, contract, state, granted_at)
VALUES (${literal(link.caller)}, ${literal(link.provider)}, 'local', ${literal(link.kind)}, ${
  literal(link.name)
}, ${link.version},
  ${literal(link.contract)}, 'granted', (extract(epoch FROM clock_timestamp()) * 1000)::bigint)
ON CONFLICT (caller, provider, kind, name, version) DO UPDATE SET state = 'granted', publisher = excluded.publisher,
  contract = excluded.contract, granted_at = excluded.granted_at, revoked_at = NULL, revision = current.revision + 1
WHERE current.state <> 'granted' OR current.publisher IS DISTINCT FROM excluded.publisher
  OR current.contract IS DISTINCT FROM excluded.contract;`).join("\n")
