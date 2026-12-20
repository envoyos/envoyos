/**
 * Installed projections stay in PostgreSQL. Only the owner can publish or discover them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import type { Call } from "@envoyos/identity/Contract"
import { Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { Projection } from "@envoyos/sdk/Search"
import { advance, lockIndex, write } from "@envoyos/search/Indexing"
import type { Provider } from "@envoyos/search/Providers"
import { documents } from "@envoyos/search/Schema"
import { and, eq, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { providers } from "./Providers.ts"

/** @internal */
export const project = Effect.fn("Installed.project")(
  function*(call: Call, row: Installation, kind: string, payload: Schema.Json) {
    if (call.actor?.kind !== "owner") return yield* new Forbidden()
    if (!Schema.is(Projection)(payload) || payload.kind !== kind) return yield* new Invalid({ field: "payload" })
    if (!row.release.manifest.resources?.some((resource) => resource.name === kind)) return yield* new Missing()

    const { tx } = call
    if (yield* blocked(tx, "search", [row.id])) return false
    const { active, models } = yield* lockIndex(tx)
    const { id, revision, title, text, deleted, path } = payload
    const content = row.grants.includes("search.content")
    const changed = yield* write(
      tx,
      { app: row.id, kind },
      { id, revision, title, text: content ? text : "", deleted, owner: call.actor.id },
      models,
      { path: deleted ? "" : path, semantic: content && row.grants.includes("search.semantic") }
    )
    if (changed) yield* advance(tx, active)
    return true
  }
)

const allowed = and(
  eq(installations.status, "active"),
  eq(installations.healthy, true),
  sql`${installations.grants} @> '["search.index"]'::jsonb and not exists (select 1 from ${blockedCapabilities} where ${blockedCapabilities.app}=${installations.id}::text and ${blockedCapabilities.capability}='search')`
)

/** @internal */
export const searchGrants = (call: Call) =>
  call.tx.select({ id: installations.id, revision: installations.revision }).from(installations).where(allowed).orderBy(
    installations.id
  )

/** @internal */
export const installedProviders = Effect.gen(function*() {
  const db = yield* Database
  const rows = yield* db.select({
    id: installations.id,
    revision: installations.revision,
    origin: installations.origin,
    release: installations.release
  }).from(installations).where(allowed).orderBy(installations.id)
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
      resolve: Effect.fnUntraced(function*(viewer, id) {
        if (viewer.audience !== "owner") return
        const [item] = yield* db.select({ ...fields, path: documents.localPath }).from(documents).innerJoin(
          installations,
          eq(installations.id, app)
        ).where(
          and(
            scope,
            allowed,
            eq(installations.revision, row.revision),
            eq(documents.id, id),
            eq(documents.owner, viewer.owner)
          )
        )
        if (!item?.path || !Schema.is(Projection.fields.path)(item.path)) return
        return { ...item, link: row.origin + item.path }
      })
    }
  }))
})

/** @internal */
export const rebuildSources = (apps: ReadonlyArray<string>) =>
  Effect.zipWith(providers(apps), installedProviders, (registered, installed) => [...registered, ...installed])
