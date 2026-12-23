/**
 * Backlinks: the installed records that link to one record, for the record's own app and for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { format, parse, type Reference, resourceName } from "@envoyos/sdk/Resource"
import { BacklinkQuery } from "@envoyos/sdk/Search"
import { documents, links } from "@envoyos/search/Schema"
import { and, eq, sql } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"

import { policy } from "./AppSearch.ts"
import { indexable } from "./InstalledSearch.ts"

// A cursor is the last source's reference and its relation. Neither contains a space, so the last one splits them.
const cursorOf = (source: Reference, relation: string) => format(source) + " " + relation

const position = (cursor: string) => {
  const split = cursor.lastIndexOf(" ")
  const source = parse(cursor.slice(0, split))
  const relation = cursor.slice(split + 1)
  if (split < 0 || Option.isNone(source) || !Schema.is(resourceName)(relation)) return

  return [source.value.app, source.value.kind, source.value.id, relation] as const
}

/**
 * The owner's records that link to `target`, ordered by source app, kind, id and relation. A source counts only while
 * its installation is active, healthy, holds `search.index` and is not blocked from search, so blocking an app hides
 * its links at once. Each source carries its title from the search index. With `caller`, an installed app asks: a
 * source in another app counts only while the `apps` kill switch blocks neither app, and its title shows only when
 * the caller may search that kind through a granted search link. Otherwise the title is empty, so `references.resolve` decides what the caller sees.
 * Fails `Forbidden` for anyone but the owner, and `Invalid` for a cursor this function did not return.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const backlinks = Effect.fn("Links.backlinks")(
  function*(
    target: Reference,
    query: { readonly cursor?: string; readonly limit?: number },
    caller?: Installation
  ) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor

    if (actor?.kind !== "owner") return yield* new Forbidden()

    const searchable = caller
      ? new Set(
        (yield* policy(caller.id)).kinds.filter((entry) => entry.indexable).map((entry) => entry.app + "/" + entry.kind)
      )
      : undefined
    const crossApp = caller &&
      sql`(${installations.id} = ${caller.id} or not exists (select 1 from ${blockedCapabilities} where ${blockedCapabilities.capability} = 'apps' and ${blockedCapabilities.app} in (${installations.id}::text, ${caller.id})))`

    const after = query.cursor === undefined ? undefined : position(query.cursor)
    if (query.cursor !== undefined && !after) return yield* new Invalid({ field: "cursor" })

    const limit = query.limit ?? 50
    const order = [installations.slug, links.kind, links.id, links.relation].map((column) => sql`${column} collate "C"`)
    const rows = yield* tx.select({
      app: installations.slug,
      kind: links.kind,
      id: links.id,
      relation: links.relation,
      title: documents.title
    }).from(links)
      .innerJoin(
        documents,
        and(eq(documents.app, links.app), eq(documents.kind, links.kind), eq(documents.id, links.id))
      )
      .innerJoin(installations, sql`${installations.id}::text = ${links.app}`)
      .where(and(
        eq(links.targetApp, target.app),
        eq(links.targetKind, target.kind),
        eq(links.targetId, target.id),
        eq(links.owner, actor.id),
        indexable,
        crossApp,
        after && sql`(${sql.join(order, sql`, `)}) > (${sql.join(after.map((value) => sql`${value}`), sql`, `)})`
      ))
      .orderBy(...order)
      .limit(limit + 1)

    const items = rows.slice(0, limit).map(({ app, kind, id, relation, title }) => ({
      source: { app, kind, id },
      relation,
      title: !caller || app === caller.slug || searchable?.has(app + "/" + kind) ? title : ""
    }))
    const last = items.at(-1)

    return rows.length > limit && last ? { items, cursor: cursorOf(last.source, last.relation) } : { items }
  }
)

/**
 * The installed `links.read` operation: backlinks to one of the caller's own records, whose kind is the resource.
 * The caller's `links.read` grant is checked before this runs.
 * @internal
 */
export const installedBacklinks = Effect.fn("Installed.backlinks")(
  function*(row: Installation, kind: string, payload: Schema.Json) {
    if (!Schema.is(BacklinkQuery)(payload)) return yield* new Invalid({ field: "payload" })
    if (!row.release.manifest.resources?.some((resource) => resource.name === kind)) return yield* new Missing()

    return yield* backlinks({ app: row.slug, kind, id: payload.id }, payload, row)
  }
)
