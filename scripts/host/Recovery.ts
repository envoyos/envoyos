/**
 * Cold backups of the complete PostgreSQL cluster. Restore never overwrites an existing volume.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Console, Effect, FileSystem, Path } from "effect"
import { randomBytes } from "node:crypto"

import { type Host, type Slot, type State, write, writeText } from "./Installation.ts"
import { type Runtime, runtime } from "./Runtime.ts"

/** @internal */
export const freshVolume = (host: Host) => host.config.project + "-" + randomBytes(8).toString("hex")

/** @internal */
export const capacity = Effect.fnUntraced(function*(db: Runtime) {
  const path = yield* Path.Path
  // Allow room for the cold archive and a complete second cluster even on a shared disk.
  yield* db.compose(
    "run",
    "--rm",
    "--no-deps",
    "-T",
    "-v",
    path.resolve("backups") + ":/snapshot:ro",
    "--entrypoint",
    "sh",
    "postgres",
    "-ec",
    [
      "data=/var/lib/postgresql",
      "test -n \"$(find \"$data\" -name PG_VERSION -print -quit)\"",
      "size=$(du -sk \"$data\" | cut -f1)",
      "need=$((size * 2 + 262144))",
      "for dir in /snapshot \"$data\"; do",
      `  free=$(df -Pk "$dir" | tail -1 | awk '{print $4}')`,
      "  if [ \"$free\" -lt \"$need\" ]; then echo \"Insufficient free space for the database copy and backup\" >&2; exit 1; fi",
      "done"
    ].join("\n")
  )
})

const archive = Effect.fnUntraced(function*(db: Runtime, id: string, restore: boolean) {
  if (!/^\d{13}-[a-f0-9]{8}$/.test(id)) return yield* Effect.fail("Invalid backup identifier.")
  const path = yield* Path.Path
  const mount = path.resolve("backups", id)
  // The same pinned PostgreSQL image supplies tar, sha256sum and the correct numeric database owner.
  yield* db.compose(
    "run",
    "--rm",
    "--no-deps",
    "-T",
    "-v",
    mount + ":/snapshot" + (restore ? ":ro" : ""),
    "--entrypoint",
    "sh",
    "postgres",
    "-ec",
    "cd /snapshot; data=/var/lib/postgresql; " + (restore ?
      "test -z \"$(ls -A \"$data\")\"; sha256sum -c checksum; tar -xpf cluster.tar -C \"$data\"" :
      "test -n \"$(find \"$data\" -name PG_VERSION -print -quit)\"; test -z \"$(find \"$data\" -name postmaster.pid -print -quit)\"; tar -cpf cluster.tar -C \"$data\" .; sha256sum cluster.tar > checksum; sha256sum -c checksum; tar -tf cluster.tar >/dev/null")
  )
})

/** @internal */
export const snapshot = Effect.fnUntraced(function*(db: Runtime, state: State, keep?: string) {
  const fs = yield* FileSystem.FileSystem
  const id = String(yield* Clock.currentTimeMillis) + "-" + randomBytes(4).toString("hex")
  yield* fs.makeDirectory("backups/" + id, { mode: 0o700 })
  yield* archive(db, id, false)
  yield* write("backups/" + id + "/state.json", state)
  // A verified cold archive is the rollback path. Keep its predecessor within the local budget.
  let retained = Number((yield* fs.stat("backups/" + id + "/cluster.tar")).size)
  let copies = 1
  const archives = (yield* fs.readDirectory("backups")).filter((name) => /^\d{13}-[a-f0-9]{8}$/.test(name))
  for (const previous of archives.sort().reverse()) {
    if (previous >= id || previous === keep) continue
    const folder = "backups/" + previous
    if ((yield* fs.lstat(folder)).type !== "Directory") continue
    const files = yield* fs.readDirectory(folder)
    if (files.sort().join("/") !== "checksum/cluster.tar/state.json") continue
    const entries = yield* Effect.forEach(files, (file) => fs.lstat(folder + "/" + file))
    if (entries.some((entry) => entry.type !== "File")) continue
    const bytes = Number(entries[1].size)
    if (
      copies < 2 && Number(id.slice(0, 13)) - Number(previous.slice(0, 13)) <= 30 * 86400000 &&
      retained + bytes <= 32 * 1024 ** 3
    ) {
      retained += bytes
      copies++
      continue
    }
    yield* fs.remove(folder, { recursive: true })
  }
  yield* Console.log("Verified local database backup", id)
  return id
})

/**
 * Restore an archive into the target's volume, which the caller allocates with freshVolume.
 * @internal
 */
export const restored = Effect.fnUntraced(function*(host: Host, id: string, current: Slot) {
  const db = yield* runtime(host, current)
  yield* archive(db, id, true)
  yield* db.up("postgres")
  return { current, db }
})

/** @internal */
export const restorePoint = Effect.fnUntraced(function*(host: Host, id: string) {
  if (!/^\d{13}-[a-f0-9]{8}$/.test(id)) return yield* Effect.fail("Invalid backup identifier.")
  const point = yield* host.read("backups/" + id + "/state.json")
  return point.current
})

/** Recover only on a blank host using the volume name from the matching encrypted kit. @internal */
export const recoverArchive = Effect.fnUntraced(function*(db: Runtime, volume: string, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) return yield* Effect.fail("Supply a full snapshot ID from archive list.")
  yield* db.compose(
    "run",
    "--rm",
    "-T",
    "--no-deps",
    "--entrypoint",
    "sh",
    "postgres",
    "-ec",
    "cd /var/lib/postgresql; test -z \"$(ls -A)\" || { echo \"Recovery needs an empty database volume.\" >&2; exit 1; }; mkdir 19; chown postgres:postgres 19"
  )
  yield* db.compose("run", "--rm", "-T", "--no-deps", "-v", volume + ":/restore", "backup", "backup", "recover", id)
  // Reapply volume permissions and verify the logins from the recovered kit before serving requests.
  yield* db.up("postgres")
  yield* db.compose("run", "--rm", "-T", "provision")
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory("state/managed", { recursive: true, mode: 0o700 })
  yield* writeText("state/managed/recovered", id)
  yield* fs.remove("state/scheduled-update.json", { force: true })
  yield* Console.log("Verified the cluster. Confirm the old host and workers are offline before starting services.")
})
