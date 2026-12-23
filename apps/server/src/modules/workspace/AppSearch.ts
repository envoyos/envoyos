/**
 * Search for installed apps: an app searches the owner's records of its own kinds and of the kinds the owner granted
 * it from other apps through `uses[].search`.
 * @stability unstable
 * @since 0.0.1
 */
import { decide } from "@envoyos/applications/Access"
import { current } from "@envoyos/applications/Links"
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { CurrentActor, provideRequest, RequestContext } from "@envoyos/identity/Contract"
import { Conflict, Forbidden, Invalid } from "@envoyos/sdk/Errors"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Query } from "@envoyos/sdk/Search"
import { search } from "@envoyos/search/Documents"
import { eq } from "drizzle-orm"
import { Effect, Predicate, Schema } from "effect"

import * as Failure from "../../platform/http/Failure.ts"
import * as WorkspaceFailure from "./Failure.ts"
import { installedProviders, searchGrants } from "./InstalledSearch.ts"

const searchFailure = Failure.declare(WorkspaceFailure.search)

const scope = (app: string, kind: string) => app + "/" + kind

/**
 * What the caller may search now: its own kinds and each kind of a granted, current search link. A kind stays
 * searchable only while its installation may index search. The revisions in each entry change with any grant, block
 * or release, so comparing two reads shows whether access changed between them.
 * @internal
 */
export const policy = Effect.fnUntraced(function*(caller: InstallationId) {
  const tx = yield* CurrentTransaction

  const [row] = yield* tx.select().from(installations).where(eq(installations.id, caller))
  const allowed = row !== undefined &&
    (yield* decide(row, { operation: "search.query", resource: "*" }, true)).decision === "allow"
  if (!row || !allowed) return { revision: row?.revision ?? 0, kinds: [] }

  const own = (row.release.manifest.resources ?? []).map(({ name }) => ({
    app: row.slug,
    kind: name,
    installation: row.id,
    revision: row.revision,
    link: null
  }))
  const linked = yield* Effect.forEach(
    (row.release.manifest.uses ?? []).flatMap((use) => (use.search ?? []).map((kind) => ({ app: use.app, kind }))),
    ({ app, kind }) =>
      Effect.map(current(row.id, { provider: app, kind: "search", name: kind, version: 0 }), (found) =>
        found && {
          app,
          kind,
          installation: found.provider.id,
          revision: found.provider.revision,
          link: { id: found.link.id, revision: found.link.revision }
        })
  )
  const indexable = new Set((yield* searchGrants()).map(({ id }) => id))

  return {
    revision: row.revision,
    kinds: [...own, ...linked.filter(Predicate.isNotUndefined)].map((entry) => ({
      ...entry,
      indexable: indexable.has(entry.installation)
    }))
  }
})

/**
 * The installed `search.query` operation, for the owner only. Fails `Forbidden` for a guest and for a kind the caller
 * may not search. The access read before the search is read again after it, and any change answers `Conflict`, so a
 * link revoked or a source blocked during the search discloses nothing. Each hit names its record by manifest id.
 * @internal
 */
export const installedSearch = Effect.fn("Installed.search")(
  function*(row: Installation, resource: string, payload: Schema.Json) {
    const actor = yield* CurrentActor
    const request = yield* RequestContext

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (resource !== "*") return yield* new Invalid({ field: "resource" })
    const { query, kinds, ...page } = yield* Schema.decodeUnknownEffect(Query)(payload).pipe(
      Effect.mapError(() => new Invalid({ field: "payload" }))
    )

    const before = yield* policy(row.id)
    const permitted = new Set(before.kinds.map(({ app, kind }) => scope(app, kind)))
    if (kinds?.some(({ app, kind }) => !permitted.has(scope(app, kind)))) return yield* new Forbidden()

    const wanted = kinds ? new Set(kinds.map(({ app, kind }) => scope(app, kind))) : permitted
    const sources = new Map(
      before.kinds.filter((entry) => entry.indexable && wanted.has(scope(entry.app, entry.kind))).map((entry) => [
        scope(entry.installation, entry.kind),
        entry
      ])
    )

    return Effect.gen(function*() {
      const db = yield* Database
      const providers = (yield* installedProviders).filter((provider) =>
        sources.has(scope(provider.app, provider.kind))
      )
      const results = yield* search(
        providers,
        { audience: "owner", owner: actor.id, environment: "private", grantRevision: "owner" },
        query,
        { ...page, semanticApps: providers.map((provider) => provider.app) }
      )

      // A link revoked or a source blocked during the search could disclose a record the caller no longer sees.
      const after = yield* db.transaction((tx) => provideRequest(tx, actor, request)(policy(row.id)))
      if (JSON.stringify(before) !== JSON.stringify(after)) return yield* new Conflict()

      return {
        items: results.items.flatMap(({ app, kind, id, title, snippet, link }) => {
          const source = sources.get(scope(app, kind))
          return source ? [{ reference: { app: source.app, kind, id }, title, snippet, url: link }] : []
        }),
        ...results.semantic ? { semantic: results.semantic } : {}
      }
    }).pipe(searchFailure)
  }
)
