/**
 * Rehearsal checks that a recovery archive and the cluster restored from it match the captured manifest.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"

import { catalogue, credentials, type Manifest, query } from "./ArchiveCatalogue.ts"
import { checksum } from "./ArchiveFiles.ts"
import { HostStateInvalid, RecoveryRefused } from "./HostError.ts"

/**
 * Check that the kit matches and every copied object is present with the catalogued size and digest.
 * @internal
 */
export const verify = Effect.fnUntraced(function*(record: Manifest) {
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

/**
 * Check a restored cluster: same catalogue, populated databases, a usable owner login and isolated app roles.
 * @internal
 */
export const cluster = Effect.fnUntraced(function*(record: Manifest) {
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
