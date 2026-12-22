/**
 * Installed projections stay in PostgreSQL. Only the owner can publish or discover them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { Projection } from "@envoyos/sdk/Search"
import { write } from "@envoyos/search/Indexing"
import type { Provider } from "@envoyos/search/Providers"
import { documents } from "@envoyos/search/Schema"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { providers } from "./Providers.ts"

/**
 * Writes the owner's search projection for a declared resource of an installed app. `false` when search is blocked.
 * @internal
 */
export const project = Effect.fn("Installed.project")(
  function*(row: Installation, kind: string, payload: Schema.Json) {
    const actor = yield* CurrentActor

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (!Schema.is(Projection)(payload) || payload.kind !== kind) return yield* new Invalid({ field: "payload" })
    if (!row.release.manifest.resources?.some((resource) => resource.name === kind)) return yield* new Missing()

    const tx = yield* CurrentTransaction
    if (yield* blocked(tx, "search", [row.id])) return false
    const { id, revision, title, text, deleted, path, links } = payload
    const content = row.grants.includes("search.content")
    yield* write(
      tx,
      { app: row.id, kind },
      { id, revision, title, text: content ? text : "", deleted, owner: actor.id, ...(links ? { links } : {}) },
      { path: deleted ? "" : path, semantic: content && row.grants.includes("search.semantic") }
    )
    return true
  }
)

/**
 * Installations that may index search now: active, healthy, granted `search.index` and not blocked.
 * @internal
 */
export const indexable = and(
  eq(installations.status, "active"),
  eq(installations.healthy, true),
  sql`${installations.grants} @> '["search.index"]'::jsonb and not exists (select 1 from ${blockedCapabilities} where ${blockedCapabilities.app}=${installations.id}::text and ${blockedCapabilities.capability}='search')`
)

/**
 * The active, healthy installations allowed to index search, with their revisions.
 * @internal
 */
export const searchGrants = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  return yield* tx.select({ id: installations.id, revision: installations.revision }).from(installations).where(
    indexable
  ).orderBy(
    installations.id
  )
})

/**
 * Search providers for the resources that indexable installed apps declare.
 * @internal
 */
export const installedProviders = Effect.gen(function*() {
  const db = yield* Database
  const rows = yield* db.select({
    id: installations.id,
    revision: installations.revision,
    origin: installations.origin,
    release: installations.release
  }).from(installations).where(indexable).orderBy(installations.id)
  return rows.flatMap((row) => (row.release.manifest.resources ?? []).map(({ name: kind }): Provider => {
    const app = row.id
    const scope = and(eq(documents.app, app), eq(documents.kind, kind), eq(documents.deleted, false))
    const fields = {
      id: documents.id,
      revision: documents.revision,
      owner: documents.owner,
      title: documents.title,
      text: documents.body
    }
    return {
      app,
      kind,
      route: "/" + app + "/" + kind,
      localOnly: true,
      enumerate: Effect.fnUntraced(function*(after, limit) {
        return yield* db.select(fields).from(documents).where(
          and(scope, sql`${documents.id} collate "C" > ${after ?? ""}`)
        ).orderBy(
          sql`${documents.id} collate "C"`
        ).limit(limit)
      }),
      resolveMany: Effect.fnUntraced(function*(viewer, ids) {
        if (viewer.audience !== "owner" || !ids.length) return new Map()

        const items = yield* db.select({ ...fields, path: documents.localPath }).from(documents).innerJoin(
          installations,
          eq(installations.id, app)
        ).where(
          and(
            scope,
            indexable,
            eq(installations.revision, row.revision),
            inArray(documents.id, ids),
            eq(documents.owner, viewer.owner)
          )
        )

        return new Map(
          items.flatMap(({ path, ...item }) =>
            path && Schema.is(Projection.fields.path)(path) ? [[item.id, { ...item, link: row.origin + path }]] : []
          )
        )
      })
    }
  }))
})

/**
 * The registered and installed search providers, for a full index rebuild.
 * @internal
 */
export const rebuildSources = (apps: ReadonlyArray<string>) =>
  Effect.zipWith(providers(apps), installedProviders, (registered, installed) => [...registered, ...installed])
