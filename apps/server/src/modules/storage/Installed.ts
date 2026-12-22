/**
 * Installed object operations. The issuer checks the installation grant before dispatch.
 * @stability unstable
 * @since 0.0.1
 */
import { active, type Installation } from "@envoyos/applications/Registry"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import { CurrentActor, provideRequest, RequestContext } from "@envoyos/identity/Contract"
import { Conflict, Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { ObjectId, ShareId, Uuid } from "@envoyos/sdk/Identifiers"
import { Job } from "@envoyos/sdk/Processing"
import { Grant } from "@envoyos/sdk/Sharing"
import { Adoption, Collection, FileQuery, Handoff, Reservation } from "@envoyos/sdk/Storage"
import { shares } from "@envoyos/sharing/Schema"
import { createShare, revokeShare } from "@envoyos/sharing/shares/Issue"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { type Access, UploadError } from "@envoyos/storage/Contract"
import { lookup, mutate, page, statistics, thumbnail } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { checkCollection, collectionId } from "@envoyos/storage/uploads/Collections"
import { authorize, pending } from "@envoyos/storage/uploads/Lifecycle"
import { inventory, lockQuota } from "@envoyos/storage/uploads/Quota"
import { collections, objects, processingJobs, uploads } from "@envoyos/storage/uploads/Schema"
import { abort, complete, sign, start } from "@envoyos/storage/uploads/Uploads"
import { and, eq, isNull, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect, Option, Schema } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { ProcessingSettings } from "../../config/ProcessingSettings.ts"
import { runJob } from "../processing/Jobs.ts"
import { collect } from "../processing/Transport.ts"
import { resourceVersion } from "./Access.ts"
import { adopt, handOff } from "./Handoffs.ts"

const usesProvider = (operation: string) =>
  operation === "storage.objects.read" || operation === "storage.objects.reserve" ||
  operation === "storage.objects.write" ||
  operation === "storage.objects.publish" || operation === "storage.objects.adopt" ||
  operation === "storage.processing.run"

const id = Uuid
const target = Schema.Struct({ id })
const part = Schema.Struct({ id, offset: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) })
const cancel = Schema.Struct({ id, abort: Schema.Literal(true) })
const download = Schema.Struct({ id, download: Schema.Literal(true) })
const preview = Schema.Struct({ id, preview: Schema.Literal(true) })
const signed = Schema.Struct({ id, number: Schema.Int })
const inline = Schema.Struct({ id, body: Schema.String.check(Schema.isMaxLength(1398104)) })
const publish = Schema.Struct({ id, consent: Schema.Boolean })
const grant = Schema.Struct({ id, options: Grant })
const revoke = Schema.Struct({ revoke: ShareId })

/**
 * Authorizes in the caller's transaction and returns provider work as an effect to run after commit. That work opens
 * its own short transactions and rechecks the capability and the installation revision in each, so no SQL lock is
 * held across a provider call.
 * @internal
 */
export const storageOperation = Effect.fn("Installed.storage")(
  function*(installation: Installation, operation: string, resource: string, payload: Schema.Json) {
    const actor = yield* CurrentActor
    const request = yield* RequestContext
    const { traceId, now } = request

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (!installation.release.manifest.resources?.some((item) => item.name === resource)) return yield* new Missing()
    const app = installation.id
    const owner = actor.id
    const collection = collectionId(app, resource)
    const tx = yield* CurrentTransaction
    const access: Access = {
      app,
      owner,
      principal: owner,
      check: Effect.fnUntraced(function*(transaction) {
        if (yield* blocked(transaction, "storage", [app])) return yield* new Forbidden()
      })
    }
    // Provider work commits in its own transactions. Each rechecks the installation and carries the request trace
    // to the events it publishes, as the authorization transaction did.
    const current: Access = {
      ...access,
      check: Effect.fnUntraced(function*(transaction, mode, bytes) {
        const span = yield* Effect.currentSpan.pipe(Effect.option)
        const origin = Option.match(span, { onNone: () => "", onSome: ({ spanId }) => traceId + ":" + spanId })
        yield* transaction.execute(sql`select set_config('workspace.trace',${traceId},true),
          set_config('workspace.originating_span',${origin},true)`)
        yield* access.check(transaction, mode, bytes)
        const live = yield* active(app).pipe(Effect.provideService(CurrentTransaction, transaction))
        if (live.revision !== installation.revision) return yield* new Conflict()
      })
    }
    yield* access.check(tx, "use", 0)
    if (
      operation !== "storage.processing.run" && usesProvider(operation) && !(yield* StorageProvider).locations.length
    ) {
      return { storageFailure: "NotConfigured" } as const
    }
    const fileIn = Effect.fnUntraced(function*(transaction: Transaction, objectId: string) {
      if (!Schema.is(ObjectId)(objectId)) return yield* new Missing()
      const row = yield* lookup(transaction, access, objectId, now)
      if (!row || row.collectionId !== collection) return yield* new Missing()
      return row
    })
    const file = (objectId: string) => fileIn(tx, objectId)
    const fileAfter = Effect.fnUntraced(function*(objectId: string) {
      const db = yield* Database
      return yield* db.transaction((transaction) => fileIn(transaction, objectId))
    })
    if (operation === "storage.objects.configure" && Schema.is(Collection)(payload)) {
      yield* lockQuota(tx, app, owner)
      if (
        (yield* tx.$count(objects, and(eq(objects.collectionId, collection), isNull(objects.deletedAt)))) ||
        (yield* tx.$count(uploads, and(eq(uploads.collectionId, collection), eq(uploads.state, "pending"))))
      ) return yield* new Conflict()
      const rules = {
        mediaTypes: [...payload.mediaTypes],
        limitBytes: payload.limitBytes,
        retentionMs: payload.retentionMs
      }
      yield* tx.insert(collections).values({ app, owner, id: collection, ...rules }).onConflictDoUpdate({
        target: [collections.app, collections.owner, collections.id],
        set: rules
      })
      return true
    }
    if (operation === "storage.objects.reserve" && Schema.is(Reservation)(payload)) {
      const { key, name, mediaType, bytes, sha256, previousId } = payload
      if (previousId) yield* file(previousId)
      return start(current, {
        key,
        name,
        mediaType,
        bytes,
        sha256,
        ...(previousId ? { previousId } : {}),
        collectionId: collection
      })
    }
    if (operation === "storage.objects.write" && Schema.is(target)(payload)) {
      return Effect.gen(function*() {
        const row = yield* authorize(current, payload.id, true)
        if (row.collectionId !== collection) return yield* new Missing()
        if (Schema.is(cancel)(payload)) {
          yield* abort(current, row.id)
          return true
        }
        yield* pending(row)
        if (Schema.is(signed)(payload)) return yield* sign(current, row.id, payload.number)
        if (!Schema.is(inline)(payload) || row.bytes > 1024 ** 2) return yield* new Invalid()
        const body = Buffer.from(payload.body, "base64")
        if (body.length !== row.bytes || sha256Hex(body) !== row.sha256 || body.toString("base64") !== payload.body) {
          return yield* new Invalid()
        }

        const provider = yield* StorageProvider
        yield* provider.put(row.location, row.key, body)

        // An abort, expiry or publication during the put already cleaned the staging key, so remove the late copy.
        const after = yield* authorize(current, row.id, true)
        if (after.state !== "pending") {
          yield* provider.remove(row.location, row.key)
          return yield* new UploadError({ reason: "Conflict" })
        }
        return true
      })
    }
    if (operation === "storage.objects.publish" && Schema.is(publish)(payload)) {
      const scanner = (yield* ProcessingSettings).scan
      return Effect.gen(function*() {
        const row = yield* authorize(current, payload.id, true)
        if (row.collectionId !== collection) return yield* new Missing()
        if (row.state !== "completed" && scanner === "managed" && !payload.consent) return yield* new Forbidden()
        const result = yield* complete(current, row.id).pipe(
          Effect.catchTag(
            "UploadError",
            (error) =>
              error.reason === "Rejected" || error.reason === "Integrity" ? Effect.succeed(null) : Effect.fail(error)
          )
        )
        if (scanner && row.state === "pending") {
          const db = yield* Database
          const version = row.previousId ? (yield* fileAfter(row.previousId)).version + 1 : 1
          // The upload can be rejected before an object exists. Keep only its reserved identity.
          yield* db.insert(processingJobs).values({
            app,
            owner,
            objectId: row.objectId,
            version,
            kind: "scan",
            implementation: scanner,
            units: row.bytes,
            consent: payload.consent,
            updatedAt: yield* Clock.currentTimeMillis,
            state: result ? "completed" : "rejected"
          }).onConflictDoNothing()
        }
        if (!result) return { rejected: true }
        const { id, name, mediaType, bytes, sha256, version } = yield* fileAfter(result.id)
        return { id, name, mediaType, bytes, sha256, version }
      })
    }
    if (operation === "storage.objects.list") {
      // The issuer authorizes listing with the read grant, which other callers of this function may not have checked.
      if (!installation.grants.includes("storage.objects.read")) return yield* new Forbidden()
      if (!Schema.is(FileQuery)(payload)) return yield* new Invalid()

      const { cursor, limit, root, source } = payload
      if (root && source) return yield* new Invalid()
      if (source) yield* file(source)

      const filter = source ? { sourceId: source } : { collectionId: collection, ...(root ? { rootId: root } : {}) }
      const result = yield* page(tx, access, now, { filter, limit, ...(cursor === undefined ? {} : { cursor }) })
      const items = result.items.map(({ id, name, mediaType, bytes, sha256, version, rootId, createdAt, ...row }) => ({
        id,
        name,
        mediaType,
        bytes,
        sha256,
        version,
        rootId,
        createdAt,
        ...(row.sourceId ? { sourceId: row.sourceId } : {}),
        ...(row.variant ? { variant: row.variant } : {})
      }))

      return { items, next: result.next }
    }
    if (operation === "storage.objects.handoff") {
      // The issuer authorizes a handoff with the share grant, which other callers of this function may not have checked.
      if (!installation.grants.includes("storage.objects.share")) return yield* new Forbidden()
      if (!Schema.is(Handoff)(payload)) return yield* new Invalid()

      const row = yield* file(payload.id)
      return yield* handOff(installation, owner, row.id, payload.to, now)
    }
    if (operation === "storage.objects.adopt") {
      if (!installation.grants.includes("storage.objects.write")) return yield* new Forbidden()
      if (!Schema.is(Adoption)(payload)) return yield* new Invalid()

      return yield* adopt(installation, current, collection, payload, now)
    }
    if (operation === "storage.objects.read") {
      if (Schema.is(Schema.Struct({ capacity: Schema.Literal(true) }))(payload)) {
        const { stored, reserved, reclaimable, limit } = yield* statistics(tx, access)
        return { used: stored, reserved, retained: reclaimable, limit }
      }
      if (!Schema.is(target)(payload)) return yield* new Invalid()
      const row = yield* file(payload.id)
      const provider = yield* StorageProvider
      if (Schema.is(preview)(payload)) {
        const image = yield* thumbnail(tx, access, row.id, now)
        if (!image) return null

        const url = yield* provider.signRead(image.location, image.key, image.name)
        return { url, bytes: image.bytes, sha256: image.sha256 }
      }
      if (Schema.is(download)(payload)) {
        const url = yield* provider.signRead(row.location, row.key, row.name)
        return { url, bytes: row.bytes, sha256: row.sha256 }
      }
      if (Schema.is(part)(payload)) {
        const { offset } = payload
        if (offset >= row.bytes) return yield* new Invalid({ field: "offset" })
        const end = Math.min(row.bytes, offset + 1024 ** 2) - 1
        return Effect.gen(function*() {
          const body = yield* collect(yield* provider.read(row.location, row.key, { start: offset, end }))
          if (body.byteLength !== end - offset + 1) return yield* new UploadError({ reason: "Integrity" })
          return { body: Buffer.from(body).toString("base64"), sha256: row.sha256, bytes: row.bytes }
        })
      }
      if (row.bytes > 1024 ** 2) return yield* new Invalid()
      return Effect.gen(function*() {
        const bytes = yield* collect(yield* provider.read(row.location, row.key))
        if (bytes.length !== row.bytes || sha256Hex(bytes) !== row.sha256) {
          return yield* new UploadError({ reason: "Integrity" })
        }
        return { body: Buffer.from(bytes).toString("base64"), sha256: row.sha256 }
      })
    }
    if (operation === "storage.objects.delete" && Schema.is(target)(payload)) {
      const row = yield* file(payload.id)
      return yield* mutate(access, row.id, "delete", access)
    }
    if (operation === "storage.processing.run" && Schema.is(Job)(payload)) {
      if (!installation.grants.includes("storage.objects.read")) return yield* new Forbidden()
      if (
        payload.kind !== "metadata" && payload.kind !== "scan" &&
        !["storage.objects.reserve", "storage.objects.write", "storage.objects.publish"].every((key) =>
          installation.grants.includes(key)
        )
      ) return yield* new Forbidden()
      const row = yield* file(payload.id)
      if (row.sourceId && payload.kind !== "scan" && payload.kind !== "metadata") return yield* new Invalid()

      return yield* runJob(current, row, payload)
    }
    if (operation === "storage.objects.share") {
      if (Schema.is(revoke)(payload)) {
        const [row] = yield* tx.select({ id: shares.id }).from(shares).innerJoin(
          objects,
          eq(objects.id, shares.resourceId)
        ).where(
          and(
            eq(shares.id, payload.revoke),
            eq(shares.resourceType, "file"),
            eq(shares.resourceName, resource),
            eq(shares.app, app),
            eq(objects.collectionId, collection),
            eq(objects.owner, owner)
          )
        )
        if (!row) return yield* new Missing()
        yield* revokeShare(row)
        return true
      }
      if (!Schema.is(grant)(payload)) return yield* new Invalid()
      yield* file(payload.id)
      const options = yield* Schema.decodeUnknownEffect(Grant)(payload.options, { onExcessProperty: "error" })
      // A passphrase is hashed between the share's transactions, so each one checks the installation and file again.
      const guard = (transaction: Transaction) =>
        current.check(transaction, "use", 0).pipe(Effect.andThen(fileIn(transaction, payload.id)))
      type Guard = ReturnType<typeof guard>
      const transact: Transact<
        Effect.Error<Guard> | EffectDrizzleQueryError | SqlError,
        Effect.Services<Guard> | Database
      > = (
        work
      ) =>
        Effect.flatMap(
          Database,
          (db) =>
            db.transaction((transaction) =>
              guard(transaction).pipe(
                Effect.andThen(
                  work((_app, id, _actions, type, live) => resourceVersion(transaction, app, id, type, now, live)).pipe(
                    // The share commits after this request, so it keeps the caller it was authorized for.
                    provideRequest(transaction, actor, { ...request, apps: [app] })
                  )
                )
              )
            )
        )
      return Effect.gen(function*() {
        const result = yield* createShare(
          transact,
          {
            ...options,
            app,
            resourceType: "file",
            resourceId: payload.id,
            audience: options.guestId ? "guest" : "link",
            actions: options.actions ?? ["preview"]
          },
          { installationRevision: installation.revision, resourceName: resource }
        )
        return { id: result.id, token: result.fragment }
      })
    }
    return yield* new Invalid()
  }
)

/** Presentation hint only. Reservation, publication and reads check current authority again. @internal */
export const storageAvailability = Effect.fnUntraced(
  function*(installation: Installation, resource: string | undefined, operation: string) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor

    const { id: app, release } = installation
    if (
      actor?.kind !== "owner" || !installation.grants.includes(operation) ||
      (resource !== undefined && !release.manifest.resources?.some((item) => item.name === resource))
    ) return { _tag: "Denied" } as const
    if (yield* blocked(tx, "storage", [app])) return { _tag: "Disabled" } as const
    if (usesProvider(operation) && !(yield* StorageProvider).locations.length) return { _tag: "NotConfigured" } as const

    if (operation === "storage.objects.reserve") {
      const usage = (yield* inventory(tx, [app], actor.id))(app)
      if (usage.stored + usage.reserved >= usage.limit) return { _tag: "QuotaExceeded" } as const
      if (resource !== undefined) {
        const scope = { app, owner: actor.id, collectionId: collectionId(app, resource) }
        const full = yield* checkCollection(tx, scope, undefined, 1).pipe(
          Effect.as(false),
          Effect.catchTag("UploadError", () => Effect.succeed(true))
        )
        if (full) return { _tag: "QuotaExceeded" } as const
      }
    }

    return { _tag: "Available" } as const
  }
)

/** Return expected transfer failures as data on the installed application channel only. @internal */
export const installedStorageOperation = Effect.fnUntraced(
  function*(installation: Installation, operation: string, resource: string, payload: Schema.Json) {
    const failure = (error: UploadError) => Effect.succeed({ storageFailure: error.reason })
    const value = yield* storageOperation(installation, operation, resource, payload).pipe(
      Effect.catchTag("UploadError", failure)
    )

    if (!Effect.isEffect(value)) return value

    return Effect.gen(function*() {
      return yield* value
    }).pipe(Effect.catchTag("UploadError", failure))
  }
)
