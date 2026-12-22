/**
 * An installed app whose `entry` collection takes small text files, with helpers that store, share and read them.
 */
import { NodeServices } from "@effect/platform-node"
import type { Installation } from "@envoyos/applications/Registry"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { redeemShare } from "@envoyos/sharing/shares/Redeem"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import type { SqlError } from "effect/sql/SqlError"
import { randomUUID } from "node:crypto"

import { resourceVersion } from "../../src/modules/storage/Access.ts"
import { installedStorageOperation } from "../../src/modules/storage/Installed.ts"
import { storagePage } from "../../src/modules/storage/Inventory.ts"
import { Postgres } from "../setup/Postgres.ts"
import { installedContext } from "./Installation.ts"
import { asRequest, type RequestValues } from "./Request.ts"

/** Runs `effect` with the storage runtime, outbound HTTP and the optional credential vault. */
export const inStorage = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) =>
    effect.pipe(
      Effect.provide([
        runtime,
        Credentials.optionalLayer.pipe(Layer.provide(FetchHttpClient.layer)),
        FetchHttpClient.layer
      ]),
      Effect.provide(NodeServices.layer)
    ))

/**
 * Every page of storage use. Other cases install apps into the same database, so one page may not hold this case's.
 */
export const allAllocations = Effect.fnUntraced(function*(request: Omit<RequestValues, "tx">) {
  const db = yield* Database
  const items: Array<Effect.Success<ReturnType<typeof storagePage>>["items"][number]> = []
  let before: string | undefined
  do {
    const page = yield* db.transaction((tx) => storagePage(before).pipe(asRequest({ ...request, tx })))
    items.push(...page.items)
    before = page.next ?? undefined
  } while (before !== undefined)

  return items
})

const Identified = Schema.Struct({ id: Schema.String })
const Published = Schema.Struct({ id: Schema.String, version: Schema.Int })
const Shared = Schema.Struct({ id: Schema.String, token: Schema.String })

/**
 * The default storage app with its `entry` collection limited to text files, six bytes and a day's retention.
 * `put` stores `abc` and publishes it, as a new version of `previousId` when given.
 */
export const textCollection = Effect.gen(function*() {
  const context = yield* installedContext
  const { db, now, request, installation, invoke } = context
  const body = Buffer.from("abc")
  const input = { bytes: body.length, sha256: sha256Hex(body), name: "note.txt", mediaType: "text/plain" }
  yield* invoke("objects.configure", { mediaTypes: ["text/plain"], retentionMs: 86400000, limitBytes: 6 })

  const reserve = (previousId?: string) =>
    invoke("objects.reserve", { ...input, key: randomUUID(), ...(previousId ? { previousId } : {}) }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Identified))
    )
  const put = Effect.fnUntraced(function*(previousId?: string) {
    const { id } = yield* reserve(previousId)
    yield* invoke("objects.write", { id, body: body.toString("base64") })

    return yield* invoke("objects.publish", { id, consent: false }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Published))
    )
  })
  const share = (id: string, live: boolean) =>
    invoke("objects.share", { id, options: { expiresAt: now + 60000, live } }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Shared))
    )
  // Each share step runs in its own transaction, as on the request paths.
  const steps = (installed: ReadonlyArray<Installation>): Transact<EffectDrizzleQueryError | SqlError> => (work) =>
    db.transaction((tx) =>
      work((app, id, _actions, type, follow) => resourceVersion(tx, app, id, type, now, follow)).pipe(
        asRequest({ ...request, tx, installed })
      )
    )
  const redeem = (fragment: string, installed: ReadonlyArray<Installation> = [installation]) =>
    redeemShare(steps(installed), { fragment })
  // The storage operations as the installed protocol serves them, which answers storage failures as values.
  const wire = Effect.fnUntraced(function*(operation: string, resource: string, payload: Schema.Json) {
    const value = yield* db.transaction((tx) =>
      installedStorageOperation(installation, operation, resource, payload).pipe(asRequest({ ...request, tx }))
    )

    return Effect.isEffect(value) ? yield* value : value
  })

  return { ...context, body, input, reserve, put, share, steps, redeem, wire }
})

/** Decodes a reply that carries an id. */
export const identified = Schema.decodeUnknownEffect(Identified)
