/**
 * The recovery manifest schema and the database catalogue an archive is checked against.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect, FileSystem, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { HostStateInvalid } from "./HostError.ts"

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
/**
 * The write position and size of application point databases at capture time.
 * @internal
 */
export const history = Schema.Struct({ lsn: Schema.String, timeline: Schema.Int, pointBytes: size })
/**
 * The recovery manifest that binds an archive to its kit, catalogue and copied objects.
 * @internal
 */
export const manifest = Schema.Struct({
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
/**
 * A decoded recovery manifest.
 * @internal
 */
export type Manifest = typeof manifest.Type
/**
 * Where the recovery manifest lives inside the archive work directory.
 * @internal
 */
export const manifestFile = "recovery/manifest.json"

/**
 * Run one SQL statement through `psql` on a local socket and return the trimmed output.
 * @internal
 */
export const query = Effect.fnUntraced(function*(sql: string, socket = "/var/run/postgresql", database = "workspace") {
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

/**
 * Digests of the kit, vault, archive key and provider settings this archive belongs to.
 * @internal
 */
export const credentials = Effect.gen(function*() {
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

/**
 * Read the installation's apps, required product files and stored objects as one consistent unit.
 * @internal
 */
export const catalogue = Effect.fnUntraced(function*(socket?: string) {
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
