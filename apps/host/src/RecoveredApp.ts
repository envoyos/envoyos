/**
 * Exercise every installed release before the restored cluster leaves isolation.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Path, Schedule, Schema } from "effect"
import { randomBytes } from "node:crypto"

import { type Deployment, resourceLimits } from "./AppCompose.ts"
import { databaseName } from "./AppDatabase.ts"
import { readSigned } from "./AppRelease.ts"
import { active } from "./AppState.ts"
import { composeService, docker, psql } from "./Docker.ts"
import { HostStateInvalid, RecoveryRefused, ReleaseRejected, RemoteUnavailable } from "./HostError.ts"
import { writeText } from "./StateFile.ts"
import { staticFiles } from "./StaticBundle.ts"

const registrations = Schema.fromJsonString(Schema.Array(Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  digest: Schema.String,
  publisher: Schema.String
})))

const staticProbe = Effect.fnUntraced(function*(image: string) {
  const fs = yield* FileSystem.FileSystem
  const dir = yield* fs.makeTempDirectoryScoped().pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot create a temporary directory for the app check." }))
  )
  const id = yield* Effect.acquireRelease(
    docker(["create", "--network", "none", "--entrypoint", "/false", image]),
    (id) => docker(["rm", "-v", id]).pipe(Effect.orDie)
  )
  yield* docker(["cp", id + ":/public/.", dir])
  yield* staticFiles(dir)
}, Effect.scoped)

const check = `
const result = await fetch("http://127.0.0.1:4100/health", { signal: AbortSignal.timeout(3000) })
const health = await result.json()
if (health.id !== process.argv[1] || health.version !== process.argv[2]) process.exit(1)
if (!result.ok) {
  // Core is deliberately offline. An issuer-dependent app can only prove its own readiness.
  const { readFileSync } = await import("node:fs")
  const probe = JSON.parse(readFileSync("/tmp/envoyos-health", "utf8"))
  if (result.status !== 503 || probe.database !== "ready" || probe.issuer !== "unavailable") process.exit(1)
}
`

const probe = Effect.fnUntraced(function*(postgres: string, dir: string, app: Deployment, network: string) {
  const fs = yield* FileSystem.FileSystem
  const limits = yield* resourceLimits(dir + "/..", app.database)
  const name = databaseName(app.id)
  const role = "probe_" + randomBytes(12).toString("hex")
  const password = randomBytes(32).toString("hex")
  const sql = (query: string) => psql(postgres, name, query, { user: "postgres" })
  // No restored credentials, issuer, provider network, published ports or write grants.
  yield* Effect.acquireRelease(
    sql(`BEGIN;
      CREATE ROLE ${role} LOGIN PASSWORD '${password}' CONNECTION LIMIT ${limits.connections};
      ALTER ROLE ${role} SET default_transaction_read_only = on;
      GRANT CONNECT ON DATABASE ${name} TO ${role};
      GRANT USAGE ON SCHEMA public TO ${role};
      GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${role};
      COMMIT;`),
    () => sql(`DROP OWNED BY ${role}; DROP ROLE ${role};`).pipe(Effect.orDie)
  )
  const file = yield* fs.makeTempFileScoped({ directory: dir }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "Cannot create the app check settings in " + dir + ".", file: dir })
    )
  )
  yield* writeText(
    file,
    `DATABASE_URL=postgresql://${role}:${password}@postgres:5432/${name}
DATABASE_POOL_MAX=${limits.connections}
ENVOYOS_INSTALLATION=${app.id}
ENVOYOS_CREDENTIAL=${randomBytes(32).toString("hex")}
ENVOYOS_ORIGIN=${app.origin}
ENVOYOS_ISSUER=${app.issuer}
ENVOYOS_PROBE_FILE=true
ENVOYOS_TRANSPORT=private
HOST=127.0.0.1
PORT=4100
`
  )
  const id = yield* Effect.acquireRelease(
    docker([
      "run",
      "-d",
      "--network",
      network,
      "--user",
      "1000:1000",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--read-only",
      "--memory=" + limits.memoryMiB + "m",
      "--cpus=" + limits.cpu,
      "--pids-limit=128",
      "--tmpfs",
      "/tmp:nosuid,nodev,noexec,size=64m",
      "--env-file",
      file,
      app.image
    ]),
    (id) => docker(["rm", "-fv", id]).pipe(Effect.orDie)
  )
  yield* docker(["exec", id, "node", "--input-type=module", "-e", check, app.slug, app.version]).pipe(
    Effect.retry({ times: 20, schedule: Schedule.spaced("1 second") }),
    Effect.mapError(() =>
      new RemoteUnavailable({
        message: "The recovered application did not answer its private health check.",
        url: "http://127.0.0.1:4100/health"
      })
    )
  )
}, Effect.scoped)

/**
 * Check that a recovered application's database matches its snapshot. App state is read under `root`.
 * @internal
 */
export const verifyRecoveredApp = Effect.fnUntraced(function*(
  root: string,
  project: string,
  snapshot: string,
  dokploy = false
) {
  if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(project) || !/^[a-f0-9]{64}$/.test(snapshot)) {
    return yield* new RecoveryRefused({ message: "Invalid recovery project or snapshot.", reason: "Mismatch" })
  }
  const network = project + (dokploy ? "_private" : "_database")
  if ((yield* docker(["network", "inspect", network, "--format", "{{.Internal}}"])) !== "true") {
    return yield* new RecoveryRefused({ message: "Recovery requires a private database network.", reason: "Unfenced" })
  }
  const path = yield* Path.Path
  const directory = path.join(root, (dokploy ? "" : "state/managed/") + "state/applications/" + project)
  const postgres = yield* composeService(project, "postgres")
  if (!/^[a-f0-9]{64}$/.test(postgres)) {
    return yield* new HostStateInvalid({ message: "Expected one recovered database." })
  }
  const result = yield* psql(
    postgres,
    "workspace",
    `SELECT current_setting('workspace.restored_from', true)
     WHERE current_setting('workspace.isolated_restore', true) = 'on';
     SELECT coalesce(jsonb_agg(json_build_object('id', id, 'digest', digest, 'publisher', publisher)
       ORDER BY (release->'manifest'->>'profile' = 'static') IS TRUE, slug), '[]')
     FROM core.installations WHERE status = 'active';`,
    { user: "postgres" }
  )
  const [point, rows] = result.split("\n")
  if (point !== snapshot) {
    return yield* new RecoveryRefused({ message: "Expected the selected isolated recovery point.", reason: "Mismatch" })
  }

  const verifyOne = Effect.fnUntraced(function*(row: typeof registrations.Type[number]) {
    const current = yield* active(directory + "/" + row.id)
    if (!current) return
    const { dir, app } = current
    const { release, digest, publisher } = yield* readSigned(dir + "/release.json")
    if (
      digest !== row.digest || publisher !== row.publisher || app.project !== project || app.id !== row.id ||
      release.image !== app.image || release.version !== app.version || release.manifest.id !== app.slug ||
      Boolean(app.static) !== (release.manifest.profile === "static")
    ) {
      return yield* new ReleaseRejected({
        message: "Application release mismatch. Restore the matching kit.",
        reason: "Mismatch"
      })
    }
    yield* (app.static ? staticProbe(app.image) : probe(postgres, dir, app, network))
  })

  // Sequential, because the probes share the restored cluster's connection budget.
  const installed = yield* Schema.decodeUnknownEffect(registrations)(rows).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The recovered cluster lists unreadable installations." }))
  )
  yield* Effect.forEach(installed, verifyOne, { discard: true })
})
