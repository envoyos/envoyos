/**
 * Disposable Docker rehearsal against the catalog release. See docs/operations/application-recovery.md.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { secretHex } from "@envoyos/crypto/Random"
import { Console, Effect, FileSystem } from "effect"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { attach, detach, migrate, render } from "../host/AppCompose.ts"
import { databaseName, docker, dropDatabase, type OperatorHost, provision } from "../host/AppOperator.ts"
import { beforeUpdate, points, purgePoints, rollbackUpdate, runPoint } from "../host/AppPoints.ts"
import { readSigned } from "../host/AppRelease.ts"
import { recover } from "../host/AppState.ts"
import { write, writeText } from "../host/Installation.ts"
import { replace, storedPoints } from "../host/PointDatabase.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { signed, release, digest, publisher } = yield* readSigned("scripts/catalog/tide.json")
  const cwd = process.cwd()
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
      "--tmpfs",
      "/var/lib/postgresql:rw,size=512m",
      "-e",
      "POSTGRES_HOST_AUTH_METHOD=trust",
      "pgvector/pgvector:1.0.0-pg19-trixie"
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
  const query = (name: string, statement: string, role = "postgres") =>
    docker(["exec", "-i", pg, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", role, "-d", name], statement)
  yield* query(
    "postgres",
    "REVOKE CONNECT ON DATABASE postgres FROM PUBLIC; REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;"
  )
  const id = randomUUID()
  const other = randomUUID()
  const db = databaseName(id)
  const peer = databaseName(other)
  const password = secretHex()
  const migrator = secretHex()
  yield* provision(pg, id, password, migrator)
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
    manual: false,
    managed: true,
    port: 4201
  }
  const host: OperatorHost = {
    issuer,
    project,
    domain: "example.org",
    managed: true,
    server: "",
    edge: Effect.fail("No edge in this rehearsal"),
    postgres: Effect.succeed(pg),
    request: () => Effect.succeed({ ...app, status: "active", healthy: false, digest, revision: 1 })
  }
  const root = "state/applications/" + project + "/" + id
  const dir = root + "/" + digest
  const settings = "TIDE_EXTENSION_ORIGIN=chrome-extension://" + "b".repeat(32) + "\n"
  yield* render(dir, app, secretHex(), password)
  yield* write(dir + "/release.json", signed)
  yield* writeText(dir + "/settings.env", settings)
  // Lose the final activation response. The next inspection must release the platform update guard too.
  yield* fs.makeDirectory("state/applications/" + project + "/plans", { recursive: true })
  yield* write("state/applications/" + project + "/plans/" + digest, {
    deployment: app,
    project,
    revision: 0,
    digest,
    hash: digest,
    grants: [],
    publisher
  })
  yield* writeText(root + "/pending", digest)
  yield* writeText(root + "/candidate", digest)
  const row = { ...app, digest, status: "active", revision: 1, healthy: true }
  assert.equal(yield* recover(host, { ...row, revision: 0 }), false)
  assert.equal(yield* recover(host, row), true)
  assert.equal(yield* fs.exists(root + "/pending"), false)
  assert.equal(yield* fs.readFileString(root + "/active"), digest)
  yield* writeText(root + "/migrator", migrator)
  yield* writeText(root + "/stopped", "")
  yield* Effect.acquireRelease(attach(pg, app), () => detach(pg, app).pipe(Effect.orDie))
  yield* migrate(pg, dir, app, migrator)
  yield* query(db, "CREATE TABLE rehearsal (i int); INSERT INTO rehearsal VALUES(1);", db + "_m")
  yield* query(peer, "CREATE TABLE rehearsal (i int); INSERT INTO rehearsal VALUES(10);", peer + "_m")

  const point = randomUUID()
  yield* runPoint(host, { action: "snapshot", slug, id, revision: 1 }, point)
  const restore = { action: "restore", slug, id, revision: 1, point, confirm: slug } as const
  assert.equal(JSON.stringify(yield* points(host)).includes("TIDE_EXTENSION_ORIGIN"), false)
  yield* Effect.flip(replace(pg, other, point))
  yield* Effect.flip(runPoint(host, { ...restore, confirm: "other" }, randomUUID()))
  yield* Effect.flip(runPoint(host, { ...restore, revision: 2 }, randomUUID()))
  yield* writeText(dir + "/settings.env", "")
  yield* query(db, "INSERT INTO rehearsal VALUES (2);", db)
  const operation = randomUUID()
  yield* beforeUpdate(host, app, operation)
  yield* query(db, "DROP TABLE rehearsal;", db + "_m")
  yield* Effect.flip(query(db, "SELECT * FROM rehearsal;", db))
  yield* rollbackUpdate(host, app, randomUUID())
  assert.equal(yield* query(db, "SELECT to_regclass('rehearsal');"), "")
  yield* rollbackUpdate(host, app, operation)
  assert.equal(yield* query(db, "SELECT count(*) FROM rehearsal;", db), "2")

  yield* query(peer, "INSERT INTO rehearsal VALUES (11);", peer)
  yield* runPoint(host, restore, randomUUID())
  assert.equal(yield* query(db, "SELECT * FROM rehearsal;", db), "1")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), settings)
  const safety = (yield* points(host)).find((row) => row.reason === "safety")
  assert.ok(safety)
  yield* runPoint(host, { ...restore, point: safety.point }, randomUUID())
  assert.equal(yield* query(db, "SELECT count(*) FROM rehearsal;", db), "2")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), "")
  assert.equal(yield* query(peer, "SELECT sum(i) FROM rehearsal;", peer), "21")
  assert.equal(yield* fs.exists(root + "/stopped"), true)
  // A readable copy can still have a migration history the signed app refuses.
  const divergent = randomUUID()
  yield* query(db, "UPDATE app_migrations SET digest = 'invalid'; INSERT INTO rehearsal VALUES (3);", db + "_m")
  yield* runPoint(host, { action: "snapshot", slug, id, revision: 1 }, divergent)
  yield* runPoint(host, restore, randomUUID())
  yield* Effect.flip(runPoint(host, { ...restore, point: divergent }, randomUUID()))
  assert.equal(yield* query(db, "SELECT * FROM rehearsal;", db), "1")
  assert.equal(yield* fs.readFileString(dir + "/settings.env"), settings)
  yield* migrate(pg, dir, app, migrator)
  assert.deepEqual((yield* points(host)).map((row) => row.reason).sort(), ["manual", "manual", "safety", "update"])
  yield* purgePoints(host, app)
  assert.deepEqual(yield* storedPoints(pg), [])
  yield* dropDatabase(pg, id)
  assert.equal(yield* query(peer, "SELECT count(*) FROM rehearsal;", peer), "2")
  yield* Console.log("App recovery, rollback, safety copy and peer isolation passed.")
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain)
