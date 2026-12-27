/**
 * Disposable Docker rehearsal against a signed Tide release.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpClient, NodeRuntime, NodeServices } from "@effect/platform-node"
import { Release } from "@envoyos/applications/Release"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { presets } from "@envoyos/protocol/DiagnosticsHost"
import { migration as outboxMigration } from "@envoyos/runtime/Outbox"
import { Config, Console, Effect, FileSystem, Predicate, Schema } from "effect"
import assert from "node:assert/strict"
import { generateKeyPairSync, randomUUID } from "node:crypto"

import { attach, Deployment, detach, migrate, render } from "../src/AppCompose.ts"
import { databaseName, dropDatabase, provision, updateConnections } from "../src/AppDatabase.ts"
import type { OperatorHost } from "../src/AppOperator.ts"
import { beforeUpdate, points, purgePoints, rollbackUpdate, runPoint } from "../src/AppPoints.ts"
import { readSigned, signRelease } from "../src/AppRelease.ts"
import { environment } from "../src/AppSettings.ts"
import { recover } from "../src/AppState.ts"
import { docker, psql } from "../src/Docker.ts"
import { HostPrecondition, HostStateInvalid, RecoveryRefused } from "../src/HostError.ts"
import { replace, storedPoints } from "../src/PointDatabase.ts"
import { readRestore } from "../src/RestoreState.ts"
import { releaseWork, settleWork } from "../src/RestoreWork.ts"
import { write, writeText } from "../src/StateFile.ts"
import { postgresImage } from "./fixtures/Images.ts"
import { tideCatalog } from "./fixtures/Tide.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = yield* Config.NonEmptyString("POINT_TIDE_RELEASE").pipe(Config.withDefault(tideCatalog))
  // Keep the immutable image but sign the rehearsal profile with a disposable publisher.
  const { release: tide } = yield* readSigned(file)
  const database = { minimum: 5, recommended: 12, listeners: 0, workflows: 0, requiresIssuer: true }
  const manifest = yield* Schema.decodeUnknownEffect(Release.fields.manifest)({
    ...tide.manifest,
    profile: "background",
    database,
    settings: [
      {
        key: "TIDE_EXTENSION_ORIGIN",
        kind: "extension-origin",
        extensionId: "b".repeat(32),
        label: "Extension",
        required: true
      },
      { key: "TIDE_AUDIT_IP_SALT", kind: "secret", label: "Audit salt", generated: true, required: true },
      { key: "TIDE_LIMIT_ACCOUNTS_PER_USER", kind: "number", label: "Account limit", required: false }
    ]
  })
  const { signed, release, digest, publisher } = yield* signRelease(
    manifest,
    tide.image,
    tide.schema.min,
    tide.schema.max,
    generateKeyPairSync("ed25519").privateKey.export({ format: "pem", type: "pkcs8" }).toString()
  )
  const cwd = process.cwd()
  const serverImage = yield* Config.NonEmptyString("POINT_SERVER_IMAGE")
  const provisionSql = yield* fs.readFileString("infrastructure/postgres/provision.sql")
  yield* fs.makeDirectory("research/scratchpad", { recursive: true })
  const work = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(work)), () => Effect.sync(() => process.chdir(cwd)))
  const project = "recovery-" + randomUUID()
  const network = yield* Effect.acquireRelease(
    docker(["network", "create", "--internal", project]),
    (key) => docker(["network", "rm", key]).pipe(Effect.orDie)
  )
  const pg = yield* Effect.acquireRelease(
    docker([
      "run",
      "--rm",
      "-d",
      "--network",
      network,
      "--network-alias",
      "postgres",
      "--tmpfs",
      "/var/lib/postgresql:rw,size=1024m",
      "-e",
      "POSTGRES_HOST_AUTH_METHOD=trust",
      postgresImage
    ]),
    (key) => docker(["rm", "-f", key]).pipe(Effect.orDie)
  )
  yield* docker([
    "exec",
    pg,
    "sh",
    "-ec",
    "for i in $(seq 1 40); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1"
  ])
  const query = (name: string, statement: string, role = "postgres") => psql(pg, name, statement, { user: role })
  yield* query(
    "postgres",
    "REVOKE CONNECT ON DATABASE postgres FROM PUBLIC; REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;"
  )
  yield* query("postgres", "CREATE DATABASE workspace;")
  yield* query("workspace", provisionSql)
  const server = yield* Effect.acquireRelease(
    docker([
      "run",
      "--rm",
      "-d",
      "--network",
      network,
      "-e",
      "DATABASE_URL=postgresql://runtime@postgres/workspace",
      "-e",
      "DATABASE_MIGRATION_URL=postgresql://migrator@postgres/workspace",
      "-e",
      "OS_DOMAIN=example.org",
      serverImage,
      "sleep",
      "infinity"
    ]),
    (key) => docker(["rm", "-f", key]).pipe(Effect.orDie)
  )
  yield* docker(["exec", server, "node", "apps/server/bundle/Migrate.js"])
  const owner = randomUUID()
  const id = Deployment.fields.id.make(randomUUID())
  const other = randomUUID()
  const db = databaseName(id)
  const peer = databaseName(other)
  const password = secretHex()
  const migrator = secretHex()
  yield* provision(pg, id, password, migrator, database.recommended)
  yield* provision(pg, other, secretHex(), secretHex())
  const slug = release.manifest.id
  const issuer = "https://api.example.org"
  const app = {
    id,
    project,
    slug,
    origin: "https://tide.example.org",
    issuer,
    image: release.image,
    version: release.version,
    database,
    manual: false,
    managed: true,
    port: 4201
  }
  const descriptor = Buffer.from(JSON.stringify(release)).toString("base64")
  yield* query(
    "workspace",
    `INSERT INTO core.owner(id) VALUES ('${owner}');
    INSERT INTO core.installations(id,slug,origin,publisher,digest,release,credential,revision,status,grants,healthy)
    SELECT '${id}','${slug}','${app.origin}','${publisher}','${digest}',convert_from(decode('${descriptor}','base64'),'UTF8')::jsonb,
      '${sha256Base64Url(secretHex())}',1,'active','[]',false;`
  )
  let loseActivation = true
  const host: OperatorHost = {
    issuer,
    project,
    domain: "example.org",
    managed: true,
    server,
    backup: Effect.die("Unexpected backup request"),
    https: Effect.die("Unexpected local HTTPS request"),
    edge: Effect.fail(new HostPrecondition({ message: "No edge in this rehearsal.", next: "Start the edge." })),
    postgres: Effect.succeed(pg),
    request: Effect.fnUntraced(function*(body: object) {
      const output = yield* docker(
        ["exec", "-i", server, "node", "apps/server/bundle/Operator.js", "applications"],
        { input: JSON.stringify(body) + "\n", timeout: "2 minutes" }
      )
      if ("action" in body && body.action === "activateRestore" && loseActivation) {
        loseActivation = false
        return yield* new HostStateInvalid({ message: "Simulated lost activation response." })
      }
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(output.split("\n").at(-1)).pipe(
        Effect.mapError(() => new HostStateInvalid({ message: "Invalid operator response." }))
      )
    })
  }
  const root = "state/applications/" + project + "/" + id
  const dir = root + "/" + digest
  const managed = yield* environment(manifest.settings!, {}, {})
  const settings = managed + "TIDE_LIMIT_ACCOUNTS_PER_USER=5\n"
  yield* render(dir, app, secretHex(), password)
  yield* write(dir + "/release.json", signed)
  yield* writeText(dir + "/settings.env", settings)
  // Lose the final activation response. The next inspection must release the platform update guard too.
  yield* fs.makeDirectory("state/applications/" + project + "/plans", { recursive: true })
  yield* write("state/applications/" + project + "/plans/" + digest, {
    deployment: app,
    ...presets.Standard,
    connections: database.recommended,
    project,
    revision: 0,
    digest,
    hash: digest,
    grants: [],
    links: [],
    confirm: [],
    publisher
  })
  yield* writeText(root + "/pending", digest)
  yield* writeText(root + "/candidate", digest)
  const row = { ...app, digest, status: "active", revision: 1, healthy: true }
  assert.equal(yield* recover(host, { ...row, revision: 0 }), false)
  assert.equal(yield* recover(host, row), true)
  assert.equal(yield* fs.exists(root + "/pending"), false)
  assert.equal(yield* fs.readFileString(root + "/active"), digest)
  yield* writeText(root + "/postgres", password)
  yield* writeText(root + "/migrator", migrator)
  yield* writeText(root + "/stopped", "")
  yield* Effect.acquireRelease(attach(pg, app), () => detach(pg, app).pipe(Effect.orDie))
  yield* migrate(pg, dir, app, migrator)
  yield* query(db, "CREATE TABLE rehearsal (i int); INSERT INTO rehearsal VALUES(1);", db + "_m")
  yield* query(peer, "CREATE TABLE rehearsal (i int); INSERT INTO rehearsal VALUES(10);", peer + "_m")

  const intent = randomUUID()
  const run = randomUUID()
  // Older catalog builds lack the outbox. Use the runtime schema for those images too.
  if (!(yield* query(db, "SELECT to_regclass('job_outbox');"))) {
    yield* query(db, outboxMigration, db + "_m")
  }
  // The synthetic job has no Tide domain record. Expose exactly that intent for the duplicate check.
  yield* query(
    db,
    `INSERT INTO job_outbox(id,installation,owner_id,revision,job,operation_key,digest,request,due)
    VALUES('${intent}','${id}','${owner}',1,'sample.send','once','digest','{"job":"sample.send","version":1,"key":"once","input":{}}',1);
    CREATE OR REPLACE VIEW envoyos_restore AS SELECT jsonb_build_object('_tag','Intent','id',id,'files','[]'::jsonb) work
    FROM job_outbox WHERE id='${intent}' AND run_id IS NULL;`,
    db + "_m"
  )
  yield* settleWork(pg, id, {
    ids: [intent],
    plan: { pending: [intent], acknowledged: [], blocked: [], timers: [], quarantined: 0 }
  })
  assert.equal(yield* query(db, "SELECT due > extract(epoch from now())*1000 FROM job_outbox;"), "t")
  yield* releaseWork(pg, id, [intent])
  assert.equal(yield* query(db, "SELECT due FROM job_outbox;"), "0")
  const point = randomUUID()
  yield* runPoint(host, { action: "snapshot", slug, id, revision: 1 }, point)
  const restore = { action: "restore", slug, id, revision: 1, point, confirm: slug } as const
  assert.equal(JSON.stringify(yield* points(host)).includes("TIDE_EXTENSION_ORIGIN"), false)
  assert.equal((yield* Effect.flip(replace(pg, other, point)))._tag, "RecoveryRefused")
  assert.ok(
    Predicate.isTagged(yield* Effect.flip(runPoint(host, { ...restore, confirm: "other" }, randomUUID())), "HostUsage")
  )
  assert.ok(
    Predicate.isTagged(yield* Effect.flip(runPoint(host, { ...restore, revision: 2 }, randomUUID())), "ReviewChanged")
  )
  yield* writeText(dir + "/settings.env", managed)
  yield* query(db, "INSERT INTO rehearsal VALUES (2);", db)
  const operation = randomUUID()
  yield* beforeUpdate(host, app, operation)
  yield* query(db, "DROP TABLE rehearsal;", db + "_m")
  assert.match(String(yield* Effect.flip(query(db, "SELECT * FROM rehearsal;", db))), /Docker exec failed/)
  yield* rollbackUpdate(host, app, randomUUID())
  assert.equal(yield* query(db, "SELECT to_regclass('rehearsal');"), "")
  yield* rollbackUpdate(host, app, operation)
  assert.equal(yield* query(db, "SELECT count(*) FROM rehearsal;", db), "2")

  yield* query(peer, "INSERT INTO rehearsal VALUES (11);", peer)
  yield* query(
    "workspace",
    `INSERT INTO workflows.runs(id,app,principal,job,key,digest,input,status,created,updated,due,deadline)
    VALUES ('${run}','${id}','${owner}','sample.send','${
      sha256Base64Url("installed:once")
    }','digest','{}','completed',1,2,1,9);`
  )
  // Keep the cluster at the runtime ceiling while replaying a restore through every crash boundary.
  yield* updateConnections(pg, other, 71 - database.recommended)
  yield* Effect.gen(function*() {
    yield* Effect.acquireRelease(
      docker([
        "run",
        "-d",
        "--rm",
        "--network",
        "none",
        "--name",
        "envoyos-migration-" + pg,
        "--entrypoint",
        "node",
        serverImage,
        "-e",
        "setTimeout(() => {}, 60000)"
      ]),
      (runner) => docker(["rm", "-f", runner]).pipe(Effect.orDie)
    )
    const refusals = yield* Effect.all([
      Effect.flip(runPoint(host, restore, randomUUID())),
      Effect.flip(migrate(pg, dir, app, migrator)),
      Effect.flip(updateConnections(pg, other, 72 - database.recommended)),
      Effect.flip(provision(pg, randomUUID(), secretHex(), secretHex(), 1))
    ], { concurrency: "unbounded" })
    assert.match(String(refusals[0]), /migrating/)
    assert.match(String(refusals[1]), /migrating/)
    assert.deepStrictEqual([refusals[2]._tag, refusals[3]._tag], ["CapacityExceeded", "CapacityExceeded"])
    assert.equal(yield* query(db, "SELECT count(*) FROM rehearsal;", db), "2")
  }).pipe(Effect.scoped)
  const ticket = randomUUID()
  const remaining = ["checking", "frozen", "copying", "swapping", "migrating", "reconciling", "verifying", "activating"]
  while (remaining.length) {
    const stage = remaining.shift()
    const interrupted = yield* Effect.exit(
      runPoint(host, restore, ticket, (receipt) => receipt.stage === stage ? Effect.interrupt : Effect.void)
    )
    assert.equal(interrupted._tag, "Failure")
    assert.equal((yield* readRestore(root))?.receipt.stage, stage)
  }
  const blocked = yield* Effect.flip(runPoint(host, restore, ticket))
  assert.ok(blocked instanceof RecoveryRefused)
  assert.equal(blocked.reason, "InProgress")
  assert.equal((yield* readRestore(root))?.receipt.stage, "blocked")
  yield* runPoint(host, { ...restore, action: "repairRestore", ticket }, randomUUID())
  yield* runPoint(host, restore, ticket)
  assert.equal((yield* readRestore(root))?.token, null)
  assert.equal((yield* readRestore(root))?.receipt.suppressed, 1)
  assert.equal(yield* query(db, "SELECT run_id FROM job_outbox;"), run)
  assert.equal(
    yield* query("workspace", "SELECT restore_generation,restoring,grants FROM core.installations;"),
    "2||[]"
  )
  assert.equal(yield* query(db, "SELECT * FROM rehearsal;", db), "1")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), settings)
  const safety = (yield* points(host)).find((row) => row.reason === "safety")
  assert.ok(safety)
  yield* runPoint(host, { ...restore, point: safety.point }, randomUUID())
  assert.equal(yield* query(db, "SELECT count(*) FROM rehearsal;", db), "2")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), managed)
  assert.equal(yield* query(peer, "SELECT sum(i) FROM rehearsal;", peer), "21")
  assert.equal(yield* fs.exists(root + "/stopped"), true)
  // A readable copy can still have a migration history the signed app refuses.
  const divergent = randomUUID()
  yield* query(db, "UPDATE app_migrations SET digest = 'invalid'; INSERT INTO rehearsal VALUES (3);", db + "_m")
  yield* runPoint(host, { action: "snapshot", slug, id, revision: 1 }, divergent)
  yield* runPoint(host, restore, randomUUID())
  const recovered = yield* Effect.flip(runPoint(host, { ...restore, point: divergent }, randomUUID()))
  assert.ok(recovered instanceof HostStateInvalid)
  assert.equal(recovered.file, root + "/restore.json")
  assert.equal(yield* query(db, "SELECT * FROM rehearsal;", db), "1")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), settings)
  assert.equal((yield* readRestore(root))?.receipt.stage, "recovered")
  yield* migrate(pg, dir, app, migrator)
  assert.deepEqual((yield* points(host)).map((row) => row.reason).sort(), ["manual", "manual", "safety", "update"])
  yield* purgePoints(host, app)
  assert.deepEqual(yield* storedPoints(pg), [])
  yield* dropDatabase(pg, id)
  assert.equal(yield* query(peer, "SELECT count(*) FROM rehearsal;", peer), "2")
  yield* Console.log("App recovery, rollback, safety copy and peer isolation passed.")
}).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp]), NodeRuntime.runMain)
