/**
 * Local PostgreSQL crash drill for the physical copy and rename boundaries.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { secretHex } from "@envoyos/crypto/Random"
import { Config, Console, Effect, FileSystem } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

import { checkUnused, databaseName, docker, dropDatabase, provision, updateConnections } from "../src/AppOperator.ts"
import { previewSpace, replace, snapshot, storedPoints } from "../src/PointDatabase.ts"
import { postgresImage } from "./fixtures/Images.ts"

const drill = Effect.gen(function*() {
  const pg = yield* Effect.acquireRelease(
    docker([
      "run",
      "--rm",
      "-d",
      "--label",
      "envoyos.test=point-database",
      "--network",
      "none",
      "--tmpfs",
      "/var/lib/postgresql:rw,size=384m",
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

  const query = (name: string, statement: string, role = "postgres") =>
    docker(["exec", "-i", pg, "psql", "-XwqAt", "-v", "ON_ERROR_STOP=1", "-U", role, "-d", name], statement + "\n")
  const id = randomUUID()
  const point = randomUUID()
  const operation = randomUUID()
  const other = randomUUID()
  const db = databaseName(id)
  const peer = databaseName(other)

  yield* query(
    "postgres",
    "REVOKE CONNECT ON DATABASE postgres FROM PUBLIC; REVOKE CONNECT ON DATABASE template1 FROM PUBLIC;"
  )
  // 100 slots minus 3 for PostgreSQL, 24 for the platform and 2 shared by migrations.
  yield* checkUnused(pg, id)
  yield* provision(pg, id, secretHex(), secretHex(), 64)
  assert.match(String(yield* Effect.flip(checkUnused(pg, id))), /already exist/)
  const contenders = [other, randomUUID()]
  const approvals = yield* Effect.all(
    contenders.map((app) => provision(pg, app, secretHex(), secretHex(), 7)),
    { concurrency: "unbounded", mode: "result" }
  )
  assert.equal(approvals.filter((result) => result._tag === "Success").length, 1)
  const winner = contenders[approvals.findIndex((result) => result._tag === "Success")]!
  const loser = contenders.find((app) => app !== winner)!
  assert.equal(yield* query("postgres", `SELECT count(*) FROM pg_roles WHERE rolname='${databaseName(loser)}';`), "0")
  yield* updateConnections(pg, id, 63)
  const edits = yield* Effect.all([
    provision(pg, loser, secretHex(), secretHex(), 1),
    updateConnections(pg, id, 64)
  ], { concurrency: "unbounded", mode: "result" })
  assert.equal(edits.filter((result) => result._tag === "Success").length, 1)
  assert.equal(
    yield* query("postgres", "SELECT sum(rolconnlimit) FROM pg_roles WHERE rolname ~ '^app_[a-f0-9]{32}$';"),
    "71"
  )
  assert.match(String(yield* Effect.flip(updateConnections(pg, winner, 8, true))), /allocate 7 connections/)
  for (const app of [id, ...contenders]) yield* dropDatabase(pg, app)

  // An interrupted CREATE ROLE may have no limit yet. Retrying still has to fit the cluster.
  yield* query("postgres", `CREATE ROLE ${db} NOLOGIN; ALTER DATABASE postgres SET envoyos.platform_connections = 32;`)
  assert.match(String(yield* Effect.flip(provision(pg, id, secretHex(), secretHex(), 64))), /allocate 63 connections/)
  yield* query("postgres", "ALTER DATABASE postgres RESET envoyos.platform_connections;")

  for (const app of [id, other]) yield* provision(pg, app, secretHex(), secretHex())
  for (const name of [db, peer]) {
    yield* query(name, "CREATE TABLE entries (i int); INSERT INTO entries VALUES(1);", name + "_m")
  }

  // Only the child host sees the wrapper. Interrupt it after PostgreSQL has committed
  // and before the host can observe success, including the otherwise tiny rename window.
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const path = yield* Config.NonEmptyString("PATH")
  const directory = "research/scratchpad"
  yield* fs.makeDirectory(directory, { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "point-" })
  yield* fs.writeFileString(
    root + "/docker",
    `#!/bin/sh
set -eu
export PATH="$ORIGINAL_PATH"
if [ "$2" != "-i" ]; then exec docker "$@"; fi
query=$(cat)
printf '%s\\n' "$query" | docker "$@"
case "$query" in *"$INTERRUPT"*) kill -KILL "$PPID";; esac
`,
    { mode: 0o700 }
  )

  const crash = Effect.fnUntraced(function*(mode: string, trigger: string) {
    const child = yield* spawner.spawn(ChildProcess.make("node", [
      "--conditions=workspace-source",
      "apps/host/test/PointDatabase.ts",
      mode,
      pg,
      id,
      point,
      operation
    ], {
      stdin: "ignore",
      stdout: "inherit",
      stderr: "inherit",
      env: { PATH: root + ":" + path, ORIGINAL_PATH: path, INTERRUPT: trigger },
      extendEnv: true
    }))

    assert.deepEqual(yield* child.exitStatus, { _tag: "Signaled", signal: "SIGKILL" })
  })

  yield* crash("snapshot", "CREATE DATABASE")
  yield* crash("snapshot", "ALLOW_CONNECTIONS true")
  assert.deepEqual(yield* storedPoints(pg), [])
  yield* snapshot(pg, id, point)
  yield* query(db, "INSERT INTO entries VALUES(2);", db)
  yield* snapshot(pg, id, point)
  const points = yield* storedPoints(pg)
  assert.equal(points.length, 1)
  const backup = points[0].name
  assert.match(String(yield* Effect.flip(query(backup, "SELECT 1;", db))), /Docker exec failed/)
  assert.match(String(yield* Effect.flip(previewSpace(pg, other, point))), /not owned by this application/)
  assert.ok((yield* previewSpace(pg, id, point)) > 67108864)

  // Leave 48 MiB in this fixture's private tmpfs, then reclaim the test file.
  yield* docker([
    "exec",
    pg,
    "sh",
    "-ec",
    "free=$(df -Pk \"$PGDATA\" | awk 'END {print $4}'); dd if=/dev/zero of=/var/lib/postgresql/reserved bs=1M count=$((free / 1024 - 48))"
  ])
  assert.match(String(yield* Effect.flip(previewSpace(pg, id, point))), /disk space/)
  yield* docker(["exec", pg, "rm", "/var/lib/postgresql/reserved"])

  yield* crash("restore", "ALLOW_CONNECTIONS true")
  assert.equal(yield* query(db, "SELECT sum(i) FROM entries;", db), "3")

  yield* Effect.all([
    crash("restore", "RENAME TO"),
    query(peer, "INSERT INTO entries VALUES(10);", peer)
  ], { concurrency: 2 })
  assert.equal(yield* query(db, "SELECT sum(i) FROM entries;", db), "1")

  yield* query(db, "INSERT INTO entries VALUES(4);", db)
  yield* replace(pg, id, point, operation)
  yield* replace(pg, id, point, operation)
  assert.equal(yield* query(db, "SELECT sum(i) FROM entries;", db), "5")
  assert.equal(
    yield* query("postgres", "SELECT count(*) FROM pg_database WHERE datname ~ '^app_[0-9a-f]{32}_[ot]';"),
    "0"
  )

  yield* replace(pg, id, point, randomUUID())
  assert.equal(yield* query(db, "SELECT sum(i) FROM entries;", db), "1")

  yield* query("postgres", `ALTER DATABASE ${backup} ALLOW_CONNECTIONS true;`)
  yield* query(backup, "UPDATE entries SET i=999;")
  yield* query("postgres", `ALTER DATABASE ${backup} ALLOW_CONNECTIONS false;`)
  assert.match(String(yield* Effect.flip(replace(pg, id, point, randomUUID()))), /content check/)
  assert.equal(yield* query(db, "SELECT sum(i) FROM entries;", db), "1")
  assert.equal(yield* query(peer, "SELECT sum(i) FROM entries;", peer), "11")

  yield* Console.log("Copy interruptions, rename replay, disk pressure, altered point and peer writes passed.")
})

const run = Effect.gen(function*() {
  const [mode, pg, id, point, operation] = process.argv.slice(2)
  if (mode === undefined) return yield* drill

  assert.match(pg, /^[0-9a-f]{64}$/)
  const label = yield* docker(["inspect", "--format", "{{index .Config.Labels \"envoyos.test\"}}", pg])
  assert.equal(label, "point-database")

  if (mode === "snapshot") return yield* Effect.asVoid(snapshot(pg, id, point))
  assert.equal(mode, "restore")
  yield* replace(pg, id, point, operation)
})

run.pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain)
