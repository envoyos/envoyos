/**
 * Installed object operations. The issuer checks the installation grant before dispatch.
 * @stability unstable
 * @since 0.0.1
 */
import { active, type Installation } from "@envoyos/applications/Registry"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { blocked } from "@envoyos/database/Capabilities"
import { type Call, denied } from "@envoyos/identity/Contract"
import { Job } from "@envoyos/sdk/Processing"
import { Grant } from "@envoyos/sdk/Sharing"
import { Collection, Reservation } from "@envoyos/sdk/Storage"
import { shares } from "@envoyos/sharing/Schema"
import { sharing } from "@envoyos/sharing/Shares"
import { type Access, UploadError } from "@envoyos/storage/Contract"
import { lookup, mutate, statistics } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { collectionId } from "@envoyos/storage/uploads/Collections"
import { authorize, pending } from "@envoyos/storage/uploads/Lifecycle"
import { lockQuota } from "@envoyos/storage/uploads/Quota"
import { collections, objects, processingJobs, uploads } from "@envoyos/storage/uploads/Schema"
import { complete, sign, start } from "@envoyos/storage/uploads/Uploads"
import { and, eq, isNull } from "drizzle-orm"
import { Config, Effect, Schema } from "effect"
import { runJob } from "../processing/Jobs.ts"
import { collect } from "../processing/Transport.ts"
import { resourceVersion } from "./Access.ts"

const id = Schema.String.check(Schema.isUUID())
const target = Schema.Struct({ id })
const part = Schema.Struct({ id, offset: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) })
const signed = Schema.Struct({ id, number: Schema.Int })
const inline = Schema.Struct({ id, body: Schema.String.check(Schema.isMaxLength(1398104)) })
const publish = Schema.Struct({ id, consent: Schema.Boolean })
const grant = Schema.Struct({ id, options: Grant })
const revoke = Schema.Struct({ revoke: id })

/** @internal */
export const storageOperation = Effect.fn("Installed.storage")(
  function*(call: Call, installation: Installation, operation: string, resource: string, payload: Schema.Json) {
    if (
      call.actor?.kind !== "owner" || !installation.release.manifest.resources?.some((item) => item.name === resource)
    ) return yield* denied
    const app = installation.id
    const owner = call.actor.id
    const collection = collectionId(app, resource)
    const { tx, now } = call
    const access: Access = {
      app,
      owner,
      principal: owner,
      check: Effect.fnUntraced(function*(transaction) {
        if (yield* blocked(transaction, "storage", [app])) return yield* denied
      })
    }
    yield* access.check(tx, "use", 0)
    const file = Effect.fnUntraced(function*(objectId: string) {
      const row = yield* lookup(tx, access, objectId, now)
      if (!row || row.collectionId !== collection) return yield* denied
      return row
    })
    if (operation === "storage.objects.configure" && Schema.is(Collection)(payload)) {
      yield* lockQuota(tx, app, owner)
      if (
        (yield* tx.$count(objects, and(eq(objects.collectionId, collection), isNull(objects.deletedAt)))) ||
        (yield* tx.$count(uploads, and(eq(uploads.collectionId, collection), eq(uploads.state, "pending"))))
      ) return yield* denied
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
      return yield* start(access, {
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
      const row = yield* authorize(access, payload.id, true)
      if (row.collectionId !== collection) return yield* denied
      yield* pending(row)
      if (Schema.is(signed)(payload)) return yield* sign(access, row.id, payload.number)
      if (!Schema.is(inline)(payload) || row.bytes > 1024 ** 2) return yield* denied
      const body = Buffer.from(payload.body, "base64")
      if (body.length !== row.bytes || sha256Hex(body) !== row.sha256 || body.toString("base64") !== payload.body) {
        return yield* denied
      }
      yield* (yield* StorageProvider).put(row.location, row.key, body)
      return true
    }
    if (operation === "storage.objects.publish" && Schema.is(publish)(payload)) {
      const row = yield* authorize(access, payload.id, true)
      if (row.collectionId !== collection) return yield* denied
      const scanner = yield* Config.String("SCAN_PROVIDER").pipe(Config.withDefault(""))
      if (row.state !== "completed" && scanner === "managed" && !payload.consent) return yield* denied
      const result = yield* complete(access, row.id).pipe(
        Effect.catchTag(
          "UploadError",
          (error) =>
            error.reason === "Rejected" || error.reason === "Integrity" ? Effect.succeed(null) : Effect.fail(error)
        )
      )
      if (scanner && row.state === "pending") {
        const version = row.previousId ? (yield* file(row.previousId)).version + 1 : 1
        // The upload can be rejected before an object exists. Keep only its reserved identity.
        yield* tx.insert(processingJobs).values({
          app,
          owner,
          objectId: row.objectId,
          version,
          kind: "scan",
          implementation: scanner,
          units: row.bytes,
          consent: payload.consent,
          updatedAt: now,
          state: result ? "completed" : "rejected"
        }).onConflictDoNothing()
      }
      if (!result) return { rejected: true }
      const { id, name, mediaType, bytes, sha256, version } = yield* file(result.id)
      return { id, name, mediaType, bytes, sha256, version }
    }
    if (operation === "storage.objects.read") {
      if (Schema.is(Schema.Struct({ capacity: Schema.Literal(true) }))(payload)) {
        const { stored, reserved, reclaimable, limit } = yield* statistics(tx, access)
        return { used: stored, reserved, retained: reclaimable, limit }
      }
      if (!Schema.is(target)(payload)) return yield* denied
      const row = yield* file(payload.id)
      if (Schema.is(part)(payload)) {
        const { offset } = payload
        if (offset >= row.bytes) return yield* denied
        const end = Math.min(row.bytes, offset + 1024 ** 2) - 1
        const body = yield* collect(yield* (yield* StorageProvider).read(row.location, row.key, { start: offset, end }))
        if (body.byteLength !== end - offset + 1) return yield* new UploadError({ reason: "Integrity" })
        return { body: Buffer.from(body).toString("base64"), sha256: row.sha256, bytes: row.bytes }
      }
      if (row.bytes > 1024 ** 2) return yield* denied
      const bytes = yield* collect(yield* (yield* StorageProvider).read(row.location, row.key))
      if (bytes.length !== row.bytes || sha256Hex(bytes) !== row.sha256) {
        return yield* new UploadError({ reason: "Integrity" })
      }
      return { body: Buffer.from(bytes).toString("base64"), sha256: row.sha256 }
    }
    if (operation === "storage.objects.delete" && Schema.is(target)(payload)) {
      yield* file(payload.id)
      return yield* mutate(access, payload.id, "delete", access)
    }
    if (operation === "storage.processing.run" && Schema.is(Job)(payload)) {
      if (!installation.grants.includes("storage.objects.read")) return yield* denied
      if (
        payload.kind !== "metadata" && payload.kind !== "scan" &&
        !["storage.objects.reserve", "storage.objects.write", "storage.objects.publish"].every((key) =>
          installation.grants.includes(key)
        )
      ) return yield* denied
      const row = yield* file(payload.id)
      if (row.sourceId && payload.kind !== "scan" && payload.kind !== "metadata") return yield* denied
      const scoped: Access = {
        ...access,
        check: Effect.fnUntraced(function*(transaction, mode, bytes) {
          yield* access.check(transaction, mode, bytes)
          const live = yield* active({ ...call, tx: transaction }, app)
          if (live.revision !== installation.revision) return yield* denied
        })
      }

      return yield* runJob(call, scoped, row, payload)
    }
    if (operation === "storage.objects.share") {
      const resolve = (_app: string, id: string, _actions: ReadonlyArray<string>, type: string, live: boolean) =>
        resourceVersion(tx, app, id, type, now, live)
      if (Schema.is(revoke)(payload)) {
        const [row] = yield* tx.select({ id: shares.id }).from(shares).innerJoin(
          objects,
          eq(objects.id, shares.resourceId)
        ).where(
          and(
            eq(shares.id, payload.revoke),
            eq(shares.app, app),
            eq(objects.collectionId, collection),
            eq(objects.owner, owner)
          )
        )
        if (!row) return yield* denied
        yield* sharing(call, "share-revoke", row, resolve)
        return true
      }
      if (!Schema.is(grant)(payload)) return yield* denied
      yield* file(payload.id)
      const options = yield* Schema.decodeUnknownEffect(Grant)(payload.options, { onExcessProperty: "error" })
      const result = yield* sharing({ ...call, apps: [app] }, "share-create", {
        ...options,
        app,
        resourceType: "file",
        resourceId: payload.id,
        audience: options.guestId ? "guest" : "link",
        actions: options.actions ?? ["preview", "download"]
      }, resolve)
      if (!("fragment" in result)) return yield* denied
      return { id: result.id, token: result.fragment }
    }
    return yield* denied
  }
)
