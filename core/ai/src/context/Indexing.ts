/**
 * Build replacement vectors outside transactions and activate only complete, current indexes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { deployment, fresh, type Principal } from "@envoyos/integrations/Authority"
import type { index } from "@envoyos/protocol/Knowledge"
import { digest, fingerprint, type Provider, type Resolved, type Viewer } from "@envoyos/search/Providers"
import { documents, embeddings, models } from "@envoyos/search/Schema"
import { and, eq, inArray, ne, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { reject } from "../Errors.ts"
import { embed } from "../Gateway.ts"
import { resolve } from "../Models.ts"
import { indexes } from "./Schema.ts"

type Profile = typeof index.Type

const match = (actor: Principal, environment: typeof indexes.$inferSelect.environment, app: string) =>
  and(eq(indexes.owner, actor.owner), eq(indexes.environment, environment), eq(indexes.app, app))

/**
 * Only a configured owner may authorize indexing for their own application.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const viewer = (actor: Principal): Viewer => ({
  owner: actor.owner,
  audience: "owner",
  grantRevision: "owner",
  environment: "private"
})

/**
 * Requests one vector per input from a pinned profile, in one gateway call. The index cannot mix dimensions or model
 * versions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const vector = Effect.fn("Knowledge.embed")(
  function*(actor: Principal, app: string, config: Profile, inputs: ReadonlyArray<string>) {
    const { profile, revision, privacy, dimension } = config
    const result = yield* embed(actor, app, { profile, revision, privacy, inputs, key: randomUUID() })

    if (result.dimension !== dimension || result.profile !== profile || result.revision !== revision) {
      return yield* reject("Malformed")
    }

    return result.vectors.map((values) => [...values])
  }
)

const missing = (actor: Principal, app: string, model: string, kinds: Array<string>) =>
  and(
    eq(documents.owner, actor.owner),
    eq(documents.app, app),
    eq(documents.deleted, false),
    inArray(documents.kind, kinds),
    sql`not exists (select 1 from ${embeddings} where ${embeddings.model} = ${model} and ${embeddings.app} = ${documents.app}
    and ${embeddings.kind} = ${documents.kind} and ${embeddings.id} = ${documents.id} and ${embeddings.digest} = ${documents.digest})`
  )

/**
 * Repeated batches fill missing revisions. Rebuilding a previous configuration rolls back to its vectors.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const build = Effect.fn("Knowledge.build")(
  function*(actor: Principal, app: string, sources: ReadonlyArray<Provider>, config: Profile) {
    yield* fresh(actor)

    const db = yield* Database
    const environment = yield* deployment
    const { profile, revision, privacy, dimension, batch } = config

    const [chosen] = yield* resolve(actor, app, {
      key: randomUUID(),
      profile,
      revision,
      privacy,
      mode: "embedding",
      prompt: "validate"
    })

    const model = digest([environment, actor.owner, app, profile, revision, dimension, privacy])

    // Stored vectors reference their model row, so it exists before the first vector and becomes active below. A
    // rebuild of a superseded configuration marks it building again, so retention keeps its vectors.
    yield* db.insert(models).values({
      key: model,
      purpose: "knowledge",
      profile,
      provider: chosen.provider,
      model: chosen.model,
      dimension,
      privacy,
      state: "building",
      created: yield* Clock.currentTimeMillis
    }).onConflictDoUpdate({ target: models.key, set: { state: "building" }, setWhere: eq(models.state, "retiring") })

    const registered = sources.filter((source) => source.app === app)
    const filter = missing(actor, app, model, registered.map((source) => source.kind))
    const pending = yield* db.select().from(documents).where(filter).orderBy(documents.kind, documents.id).limit(batch)
    const current: Array<{ readonly row: typeof pending[number]; readonly text: string }> = []

    const resolved = new Map(
      yield* Effect.forEach(
        registered,
        Effect.fnUntraced(function*(source) {
          const ids = pending.filter((row) => row.kind === source.kind).map((row) => row.id)
          const records: ReadonlyMap<string, Resolved> = ids.length
            ? yield* source.resolveMany(viewer(actor), ids)
            : new Map()

          return [source.kind, records] as const
        })
      )
    )

    for (const row of pending) {
      const live = resolved.get(row.kind)?.get(row.id)

      if (
        !live || live.deleted || live.owner !== actor.owner || live.revision !== row.revision ||
        fingerprint(live) !== row.digest
      ) continue

      current.push({ row, text: live.title + " " + live.text })
    }

    // `pending` holds at most `batch` rows, so the whole batch is one provider call.
    const vectors = current.length ? yield* vector(actor, app, config, current.map((item) => item.text)) : []

    const indexed = yield* db.transaction((tx) => Effect.gen(function*() {
      let count = 0

      for (const [position, { row }] of current.entries()) {
        const [document] = yield* tx.select().from(documents).where(
          and(
            eq(documents.app, app),
            eq(documents.id, row.id),
            eq(documents.kind, row.kind),
            eq(documents.digest, row.digest),
            eq(documents.deleted, false)
          )
        ).for("share")

        if (!document) continue

        const embedding = vectors[position]

        yield* tx.insert(embeddings).values({
          app,
          kind: row.kind,
          id: row.id,
          model,
          dimension,
          digest: row.digest,
          embedding
        }).onConflictDoUpdate({
          target: [embeddings.model, embeddings.app, embeddings.kind, embeddings.id],
          set: { dimension, digest: row.digest, embedding }
        })
        count++
      }

      return count
    }))

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [remaining] = yield* tx.select({ id: documents.id }).from(documents).where(filter).limit(1)

      if (remaining) return { model, indexed, complete: false }

      const scope = match(actor, environment, app)
      const created = yield* Clock.currentTimeMillis

      const superseded = tx.select({ model: indexes.model }).from(indexes).where(
        and(scope, eq(indexes.active, true), ne(indexes.model, model))
      )
      yield* tx.update(models).set({ state: "retiring" }).where(inArray(models.key, superseded))
      yield* tx.update(indexes).set({ active: false }).where(scope)
      yield* tx.insert(indexes).values({ owner: actor.owner, app, environment, model, active: true, config, created })
        .onConflictDoUpdate({
          target: [indexes.owner, indexes.environment, indexes.app, indexes.model],
          set: { active: true, config, created }
        })
      yield* tx.update(models).set({ state: "active", activated: created }).where(eq(models.key, model))

      return { model, indexed, complete: true }
    }))
  }
)

/**
 * Resolve the current app index without reading any document content.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const active = Effect.fnUntraced(function*(actor: Principal, app: string) {
  const db = yield* Database
  const environment = yield* deployment
  const [row] = yield* db.select().from(indexes).where(and(match(actor, environment, app), eq(indexes.active, true)))

  return row
})
