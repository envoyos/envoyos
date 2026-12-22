/**
 * Bind an encrypted physical archive to an installation, a consistent object catalogue and a kit.
 * Only the counts and verification results go to Console.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { platformVersion } from "@envoyos/protocol/Version"
import { recoveryBucket } from "@envoyos/storage/provider/RecoveryBucket"
import { Clock, Config, ConfigProvider, Console, Effect, FileSystem, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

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

const digest = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
const size = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const application = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  slug: Schema.String,
  publisher: Schema.String,
  version: Schema.NullOr(Schema.String),
  digest: Schema.String,
  manifest: digest,
  schema: Schema.Unknown,
  profile: Schema.NullOr(Schema.String),
  revision: Schema.Int,
  receipts: Schema.Int,
  status: Schema.String
})
const entry = { key: Schema.String, bytes: size }
const unit = Schema.Struct({
  system: Schema.String,
  apps: Schema.Array(application),
  required: Schema.Array(Schema.Struct({ key: Schema.String, bytes: Schema.NullOr(size) })),
  files: Schema.Array(
    Schema.Struct({ ...entry, id: Schema.String, app: Schema.String, sha256: digest, valid: Schema.Literal(true) })
  )
})
const history = Schema.Struct({ lsn: Schema.String, timeline: Schema.Int, pointBytes: size })
const manifest = Schema.Struct({
  version: Schema.Literal(1),
  at: Schema.Int,
  kit: Schema.Struct({
    generation: Schema.String.check(Schema.isUUID()),
    vault: digest,
    archive: digest,
    release: Schema.String,
    settings: Schema.NullOr(digest)
  }),
  catalogue: unit,
  history,
  products: Schema.Array(Schema.Struct({ ...entry, etag: Schema.String })),
  listed: Schema.Boolean,
  objects: Schema.Array(Schema.Struct({ ...entry, sha256: digest, type: Schema.String })),
  complete: Schema.Boolean,
  expected: size
})
type Manifest = typeof manifest.Type
const path = "recovery/manifest.json"

const query = Effect.fnUntraced(function*(sql: string, socket = "/var/run/postgresql", database = "workspace") {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make("psql", [
    "-XwAtq",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-h",
    socket,
    "-d",
    database,
    "-c",
    sql
  ], { stderr: "inherit" }))
  const value = yield* Stream.mkString(Stream.decodeText(child.stdout))
  if ((yield* child.exitCode) !== 0) {
    return yield* new HostStateInvalid({ message: "Could not read the database catalogue." })
  }

  return value.trim()
}, Effect.scoped)

const credentials = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  return {
    generation: (yield* fs.readFileString("/evidence/generation")).trim(),
    vault: (yield* fs.readFileString("/evidence/vault")).trim(),
    archive: sha256Hex(yield* fs.readFile("/keys/backup/backup_password")),
    release: platformVersion,
    settings: (yield* fs.exists("/providers/settings.json"))
      ? sha256Hex(yield* fs.readFile("/providers/settings.json"))
      : null
  }
})

const catalogue = Effect.fnUntraced(function*(socket?: string) {
  const result = yield* query(
    `
    SELECT json_build_object(
      'system', (pg_control_system()).system_identifier::text,
      'apps', coalesce((SELECT json_agg(json_build_object('id',id,'slug',slug,
        'publisher',publisher,'version',release->>'version','digest',digest,'schema',release->'schema','profile',release->'manifest'->>'profile',
        'manifest',encode(sha256(convert_to(release::text,'UTF8')),'hex'),
        'revision',revision,'receipts',restore_generation,'status',status) ORDER BY id)
        FROM core.installations), '[]'),
      'required', coalesce((SELECT json_agg(r ORDER BY key) FROM (
        SELECT 'products/'||app||'/'||key AS key, bytes FROM storage.native_objects
        UNION ALL
        SELECT checkpoint->>'key',NULL FROM workflows.runs
          WHERE job='report.generate' AND checkpoint->>'location'='local' AND checkpoint->>'key' IS NOT NULL
      ) r), '[]'),
      'files', coalesce((SELECT json_agg(json_build_object('id',o.id,'app',o.app,
        'key',b.location||'/'||b.key,'bytes',o.bytes,'sha256',o.sha256,
        'valid',b.deleted_at IS NULL AND b.reclaimed_at IS NULL AND b.app=o.app
          AND b.owner=o.owner AND b.bytes=o.bytes AND b.sha256=o.sha256) ORDER BY o.id)
        FROM storage.objects o LEFT JOIN storage.blobs b ON b.id=o.blob_id
        WHERE o.deleted_at IS NULL), '[]'))`,
    socket
  )

  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(unit))(result).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The database catalogue is invalid." }))
  )
})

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
  yield* fs.writeFileString(path, JSON.stringify(record))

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
  yield* fs.writeFileString(path, JSON.stringify({ ...record, objects, expected: entries.size, complete }))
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

const verify = Effect.fnUntraced(function*(record: Manifest) {
  const fs = yield* FileSystem.FileSystem
  if (JSON.stringify(yield* credentials) !== JSON.stringify(record.kit)) {
    return yield* new RecoveryRefused({
      message: "Recovery kit or key IDs differ. Use the matching kit and snapshot.",
      reason: "Mismatch"
    })
  }
  const expected = new Map([...record.catalogue.files, ...record.products].map((row) => [row.key, row]))
  if (!record.complete || expected.size !== record.expected || record.objects.length !== record.expected) {
    return yield* new RecoveryRefused({
      message: "Incomplete object coverage. The snapshot lacks some stored files.",
      reason: "Missing"
    })
  }

  for (const row of record.objects) {
    const entry = expected.get(row.key)
    if (!entry || entry.bytes !== row.bytes || ("sha256" in entry && entry.sha256 !== row.sha256)) {
      return yield* new RecoveryRefused({ message: "Recovered object differs from the catalogue.", reason: "Mismatch" })
    }
    expected.delete(row.key)
    const file = "recovery/" + row.sha256
    if (Number((yield* fs.stat(file)).size) !== row.bytes || (yield* checksum(fs.stream(file))) !== row.sha256) {
      return yield* new RecoveryRefused({ message: "Missing or corrupted recovery object.", reason: "Missing" })
    }
  }
})

const cluster = Effect.fnUntraced(function*(record: Manifest) {
  if (JSON.stringify(yield* catalogue("/tmp")) !== JSON.stringify(record.catalogue)) {
    return yield* new RecoveryRefused({
      message: "Restored file or application catalogue differs.",
      reason: "Mismatch"
    })
  }
  const names = (yield* query("SELECT datname FROM pg_database WHERE datname ~ '^app_[0-9a-f]{32}$'", "/tmp")).split(
    "\n"
  ).filter(Boolean)

  for (const name of ["workspace", "engine", ...names]) {
    const tables = yield* query(
      "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')",
      "/tmp",
      name
    )
    if (!(Number(tables) > 0)) {
      return yield* new RecoveryRefused({ message: "Restored database " + name + " has no tables.", reason: "Missing" })
    }
  }

  const validOwner = yield* query(
    `
    SELECT NOT EXISTS (
      SELECT FROM core.owner o WHERE bootstrap IS NULL
      AND NOT EXISTS (SELECT FROM core.passkeys p WHERE p.subject=o.id AND p.public_key <> '')
      AND (o.username IS NULL OR coalesce(o.password_hash,'') !~ '^argon2id-v1[$][^$]+[$][0-9a-f]{64}$')
    )`,
    "/tmp"
  )
  if (validOwner !== "t") {
    return yield* new RecoveryRefused({ message: "Restored owner has no usable login method.", reason: "Missing" })
  }

  for (const app of record.catalogue.apps) {
    const name = "app_" + app.id.replaceAll("-", "")
    if (!names.includes(name)) {
      if (app.profile !== "static" && app.status !== "removed") {
        return yield* new RecoveryRefused({
          message: "Restored cluster lacks the database for " + app.slug + ".",
          reason: "Missing"
        })
      }
      continue
    }
    const allowed = yield* query(
      `SELECT has_database_privilege('${name}',current_database(),'CONNECT')
      AND (SELECT count(*) FROM pg_roles WHERE rolname IN ('${name}','${name}_m')
        AND rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))=2
      AND NOT EXISTS(SELECT FROM pg_database WHERE datallowconn AND datname <> current_database()
        AND (has_database_privilege('${name}',oid,'CONNECT') OR has_database_privilege('${name}_m',oid,'CONNECT')))
      AND NOT EXISTS(SELECT FROM pg_class WHERE relname='app_migrations'
        AND has_table_privilege('${name}',oid,'INSERT,UPDATE,DELETE'))`,
      "/tmp",
      name
    )
    if (allowed !== "t") {
      return yield* new HostStateInvalid({ message: "Database permissions for " + app.slug + " are not isolated." })
    }

    // Read as the application inside a read-only transaction. Never run an app or worker during a rehearsal.
    yield* query(
      `BEGIN READ ONLY; SET LOCAL ROLE ${name}; SELECT 1 FROM public.app_migrations LIMIT 1; ROLLBACK`,
      "/tmp",
      name
    )
  }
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
  const record = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(manifest))(yield* fs.readFileString(path))
    .pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "The recovery manifest is invalid.", file: path }))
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
