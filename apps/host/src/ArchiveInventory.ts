/**
 * Bind an encrypted physical archive to an installation, a consistent object catalogue and a kit.
 * Only the counts and verification results go to Console.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { recoveryBucket } from "@envoyos/storage/provider/RecoveryBucket"
import { Clock, Config, ConfigProvider, Console, Effect, FileSystem, Schema } from "effect"

import { catalogue, credentials, history, type Manifest, manifest, manifestFile, query } from "./ArchiveCatalogue.ts"
import { cluster, verify } from "./ArchiveChecks.ts"
import { credentials as archiveCredentials } from "./ArchiveCredentials.ts"
import {
  cachedCopy,
  checksum,
  copyLocal,
  type Entry,
  keep,
  localProducts,
  pruneCache,
  readIndex,
  restoreFiles
} from "./ArchiveFiles.ts"
import { HostStateInvalid, HostUsage, isHostError, RecoveryRefused } from "./HostError.ts"
import { writeText } from "./StateFile.ts"

const source = Config.String("BACKUP_OBJECT_BUCKET").pipe(
  Config.withDefault(""),
  Effect.flatMap((bucket) => bucket ? recoveryBucket(false) : Effect.succeed(undefined))
)

const capture = Effect.fnUntraced(function*(slug?: string) {
  const fs = yield* FileSystem.FileSystem
  const at = yield* Clock.currentTimeMillis
  const kit = yield* credentials
  const current = yield* catalogue()
  const apps = current.apps.filter((row) => !slug || row.slug === slug)
  if (slug && apps.length !== 1) return yield* new HostUsage({ message: "Application is not installed." })
  const files = current.files.filter((row) => !slug || row.app === slug || row.app === apps[0].id)
  const store = yield* source
  const local = slug ? [] : yield* localProducts
  const remote = store ? yield* store.list("primary/products/" + (slug ? slug + "/" : "")) : []
  const products = [...local, ...remote]
  const available = new Map(products.map((row) => [row.key, row.bytes]))
  if (
    !slug && current.required.some(({ key, bytes }) => {
      const actual = available.get("local/" + key) ?? available.get("primary/" + key)
      return actual === undefined || (bytes !== null && bytes !== actual)
    })
  ) return yield* new HostStateInvalid({ message: "A product file or workflow checkpoint is missing." })

  const boundary = yield* query(`SELECT json_build_object('lsn',pg_current_wal_lsn(),
      'timeline',(pg_control_checkpoint()).timeline_id,
      'pointBytes',coalesce(sum(pg_database_size(oid)) FILTER (WHERE datname ~ '^app_[a-f0-9]{32}_p'),0))
      FROM pg_database`)
  const record: Manifest = {
    version: 1,
    at,
    kit,
    catalogue: { ...current, apps, files, required: slug ? [] : current.required },
    history: yield* Schema.decodeUnknownEffect(Schema.fromJsonString(history))(boundary).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Could not read the database write position." }))
    ),
    products,
    listed: !!store || (yield* fs.exists("/files/objects")),
    objects: [],
    complete: false,
    expected: 0
  }
  yield* writeText(manifestFile, JSON.stringify(record), 0o644)

  // Budget space only for content the cache lacks.
  const index = yield* readIndex
  let bytes = 0
  for (const row of [...files, ...products]) {
    if (!(yield* cachedCopy(index, row))) bytes += row.bytes
  }

  yield* Console.log(slug ? "app_" + apps[0].id.replaceAll("-", "") : Math.ceil(bytes / 1024))
})

const copy = Effect.fnUntraced(function*(record: Manifest) {
  const fs = yield* FileSystem.FileSystem
  const store = yield* source
  const live = yield* Config.String("STORAGE_BUCKET").pipe(Config.withDefault(""))
  const endpoint = yield* Config.String("BACKUP_OBJECT_ENDPOINT").pipe(Config.withDefault(""))
  const bucket = yield* Config.String("BACKUP_OBJECT_BUCKET").pipe(Config.withDefault(""))
  const origin = yield* Config.String("STORAGE_ENDPOINT").pipe(Config.withDefault(""))
  const marker = "/evidence/managed-storage"
  const matches = (yield* fs.exists(marker))
    ? (yield* fs.readFileString(marker)) === sha256Hex(endpoint + "/" + bucket)
    : !live || (live === bucket && (!origin || origin === endpoint))
  const entries = new Map<string, Entry>([...record.catalogue.files, ...record.products].map((row) => [row.key, row]))
  const index = yield* readIndex

  const copyOne = Effect.fnUntraced(function*(row: Entry) {
    const cached = yield* cachedCopy(index, row)
    if (cached) return { ...cached, etag: row.etag, fetched: false }

    if (row.key.startsWith("local/")) return { ...yield* copyLocal(row), etag: row.etag, fetched: true }
    if (!store) return undefined
    if (!row.key.startsWith("primary/")) {
      return yield* new HostStateInvalid({ message: "The catalogue names an unsupported object location." })
    }

    const result = yield* Effect.scoped(Effect.gen(function*() {
      const file = yield* store.fetch(row.key, row.bytes, row.etag)
      const sha256 = yield* keep(file.body, row.sha256)

      return { key: row.key, bytes: row.bytes, sha256, type: file.type, etag: row.etag, fetched: true }
    })).pipe(Effect.result)
    if (result._tag === "Success") return result.success
    // A missing or unreadable object leaves coverage incomplete instead of failing the database backup.
    if (result.failure._tag !== "ProviderError") return yield* Effect.fail(result.failure)
    return undefined
  })

  const copies = (yield* Effect.forEach(entries.values(), copyOne, { concurrency: 4 })).filter((row) =>
    row !== undefined
  )
  const objects = copies.map(({ key, bytes, sha256, type }) => ({ key, bytes, sha256, type }))
  const remote = store ? yield* store.list("primary/products/") : []
  if (JSON.stringify([...(yield* localProducts), ...remote]) !== JSON.stringify(record.products)) {
    return yield* new HostStateInvalid({ message: "Product files changed during backup. Retry." })
  }

  if (
    JSON.stringify(yield* credentials) !== JSON.stringify(record.kit) ||
    JSON.stringify(yield* catalogue()) !== JSON.stringify(record.catalogue)
  ) {
    return yield* new HostStateInvalid({ message: "Settings, apps or file references changed during backup. Retry." })
  }

  const complete = objects.length === entries.size && matches
  yield* writeText(manifestFile, JSON.stringify({ ...record, objects, expected: entries.size, complete }), 0o644)
  const removed = yield* pruneCache(copies)
  const fetched = copies.filter((row) => row.fetched)

  yield* Console.log(JSON.stringify({
    objects: objects.length,
    fetched: fetched.length,
    fetchedBytes: fetched.reduce((sum, row) => sum + row.bytes, 0),
    removed
  }))
  if (!complete) yield* Console.error("Incomplete object coverage. Check the reader, bucket and missing files.")
})

const publish = Effect.fnUntraced(function*(record: Manifest) {
  yield* verify(record)
  const target = yield* recoveryBucket(true)
  if ((yield* target.list("")).length) {
    return yield* new RecoveryRefused({ message: "Replacement bucket must be empty.", reason: "Occupied" })
  }

  for (const row of record.objects) {
    if (row.key.startsWith("local/")) continue
    yield* target.put(row.key, "recovery/" + row.sha256, row.type)
    yield* Effect.scoped(Effect.gen(function*() {
      const file = yield* target.fetch(row.key, row.bytes)
      if (file.type !== row.type || (yield* checksum(file.body)) !== row.sha256) {
        return yield* new RecoveryRefused({ message: "Replacement file did not verify.", reason: "Mismatch" })
      }
    }))
  }
  yield* Console.log(
    "Verified",
    record.objects.filter((row) => row.key.startsWith("primary/")).length,
    "objects in the replacement bucket."
  )
})

const program = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const action = process.argv[2]
  if (action === "credentials") return yield* archiveCredentials
  if (action === "capture") return yield* capture(process.argv[3])
  const record = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(manifest))(
    yield* fs.readFileString(manifestFile)
  )
    .pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "The recovery manifest is invalid.", file: manifestFile }))
    )

  switch (action) {
    case "copy":
      return yield* copy(record)
    case "verify":
      return yield* verify(record)
    case "cluster":
      return yield* cluster(record)
    case "rehydrate":
      return yield* restoreFiles(
        record.objects,
        "/restore-files",
        (yield* Config.String("RECOVERY_LOCAL").pipe(Config.withDefault(""))) === "1"
      )
    case "publish":
      return yield* publish(record)
    default:
      return yield* new HostUsage({ message: "Unknown archive operation." })
  }
})

program.pipe(
  Effect.scoped,
  Effect.catch((error) =>
    (isHostError(error)
      ? Console.error(error.message)
      : Effect.logError("Recovery inventory failed", error).pipe(
        Effect.andThen(
          Console.error("Recovery inventory stopped. Check keys, database, free space and object access.")
        )
      )).pipe(Effect.andThen(Effect.sync(() => {
        process.exitCode = 1
      })))
  ),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
