/**
 * Cold backups of the complete PostgreSQL cluster. Restore never overwrites an existing volume.
 * @stability unstable
 * @since 0.0.1
 */
import { minimumPasswordLength } from "@envoyos/protocol/Identity"
import { Clock, Console, Effect, FileSystem, Path, Redacted } from "effect"
import { Prompt } from "effect/cli"
import { randomBytes, randomUUID } from "node:crypto"

import { awaitDocker } from "./Docker.ts"
import { readEnvironment } from "./Environment.ts"
import { HostStateInvalid, HostUsage, RecoveryRefused } from "./HostError.ts"
import { type Host, installation, type Slot, type State } from "./Installation.ts"
import { verifyRecoveredApp } from "./RecoveredApp.ts"
import { type Runtime, runtime } from "./Runtime.ts"
import { write, writeText } from "./StateFile.ts"

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot write " + file + " in the installation directory.", file })

/**
 * A new, unique database volume name.
 * @internal
 */
export const freshVolume = (host: Host) => host.config.project + "-" + randomBytes(8).toString("hex")

/**
 * Check that the disk has room for a backup and a second cluster.
 * @internal
 */
export const capacity = Effect.fnUntraced(function*(stack: Runtime) {
  const path = yield* Path.Path
  // Allow room for the cold archive and a complete second cluster even on a shared disk.
  yield* stack.compose([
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
  ])
})

const archive = Effect.fnUntraced(function*(stack: Runtime, directory: string, restore: boolean) {
  if (!/^(\d{13}-[a-f0-9]{8}|\.\d{13}-[a-f0-9]{8}\.partial)$/.test(directory)) {
    return yield* new HostStateInvalid({ message: "Invalid backup identifier.", file: "backups/" + directory })
  }
  const path = yield* Path.Path
  const mount = path.resolve("backups", directory)
  // The same pinned PostgreSQL image supplies tar, sha256sum and the correct numeric database owner.
  yield* stack.compose([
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
  ], { timeout: "2 hours" })
})

/**
 * Take a verified database backup of the current slot.
 * @internal
 */
export const snapshot = Effect.fnUntraced(function*(stack: Runtime, state: State, keep?: string) {
  const fs = yield* FileSystem.FileSystem
  const now = yield* Clock.currentTimeMillis

  // A killed run leaves its partial folder behind. The age check spares a folder another run may still be writing.
  for (const name of yield* fs.readDirectory("backups")) {
    const started = /^\.(\d{13})-[a-f0-9]{8}\.partial$/.exec(name)?.[1]
    if (started && now - Number(started) > 3600000) {
      yield* fs.remove("backups/" + name, { recursive: true, force: true })
    }
  }

  const id = String(now) + "-" + randomBytes(4).toString("hex")
  const partial = "." + id + ".partial"

  // Retention only recognizes complete folders, so build under a name it ignores and remove it on failure.
  yield* fs.makeDirectory("backups/" + partial, { mode: 0o700 })
  yield* Effect.gen(function*() {
    yield* archive(stack, partial, false)
    yield* write("backups/" + partial + "/state.json", state)
    yield* fs.rename("backups/" + partial, "backups/" + id)
  }).pipe(Effect.onError(() => fs.remove("backups/" + partial, { recursive: true, force: true }).pipe(Effect.orDie)))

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
}, Effect.catchTag("PlatformError", () => Effect.fail(unwritable("backups"))))

/**
 * Restore an archive into the target's volume, which the caller allocates with freshVolume.
 * @internal
 */
export const restored = Effect.fnUntraced(function*(host: Host, id: string, current: Slot) {
  const stack = yield* runtime(host, current)
  yield* archive(stack, id, true)
  yield* stack.up("postgres")
  return { current, stack }
})

/**
 * The slot a backup restores to.
 * @internal
 */
export const restorePoint = Effect.fnUntraced(function*(host: Host, id: string) {
  if (!/^\d{13}-[a-f0-9]{8}$/.test(id)) {
    return yield* new HostUsage({ message: "Invalid backup identifier." })
  }
  const point = yield* host.read("backups/" + id + "/state.json")
  return point.current
})

/**
 * Print each complete local backup, newest first, with its time, release version and archive size. These are the
 * identifiers `envoyos restore` accepts.
 * @internal
 */
export const listBackups = Effect.fnUntraced(function*(host: Host) {
  const fs = yield* FileSystem.FileSystem
  const names = yield* fs.readDirectory("backups").pipe(Effect.mapError(() => unreadable("backups")))
  const ids = names.filter((name) => /^\d{13}-[a-f0-9]{8}$/.test(name)).sort().reverse()
  if (!ids.length) return yield* Console.log("No local backups. Create one with envoyos backup.")

  for (const id of ids) {
    const folder = "backups/" + id
    const files = yield* fs.readDirectory(folder).pipe(Effect.mapError(() => unreadable(folder)))
    if (files.sort().join("/") !== "checksum/cluster.tar/state.json") continue
    const point = yield* host.read(folder + "/state.json")
    const { version } = yield* host.verify(point.current.signed)
    const size = Number(
      (yield* fs.stat(folder + "/cluster.tar").pipe(Effect.mapError(() => unreadable(folder + "/cluster.tar")))).size
    )
    yield* Console.log(
      [id, new Date(Number(id.slice(0, 13))).toISOString(), version, (size / 1024 ** 2).toFixed(1) + " MiB"].join("\t")
    )
  }
})

/** Recover only on a blank host using the volume name from the matching encrypted kit. @internal */
export const recoverArchive = Effect.fnUntraced(function*(stack: Runtime, volume: string, id: string, remote = false) {
  if (!/^[a-f0-9]{64}$/.test(id)) {
    return yield* new HostUsage({ message: "Supply a full snapshot ID from archive list." })
  }
  yield* stack.compose([
    "run",
    "--rm",
    "-T",
    "--no-deps",
    "--entrypoint",
    "sh",
    "postgres",
    "-ec",
    "cd /var/lib/postgresql; test -z \"$(ls -A)\" || { echo \"Recovery needs an empty database volume.\" >&2; exit 1; }; mkdir 19; chown postgres:postgres 19"
  ])
  const files = stack.project + "_files"
  const manage = (script: string) =>
    stack.compose([
      "run",
      "--rm",
      "-T",
      "--no-deps",
      "-v",
      files + ":/restore-files",
      "--entrypoint",
      "sh",
      "postgres",
      "-ec",
      script
    ], { timeout: "2 hours" })

  yield* manage("cd /restore-files; test -z \"$(ls -A)\"; chown postgres:postgres .; chmod 700 .")
  yield* stack.compose([
    "run",
    "--rm",
    "-T",
    "--no-deps",
    "-v",
    volume + ":/restore",
    "-v",
    files + ":/restore-files",
    "-e",
    "RECOVERY_LOCAL=1",
    ...remote ? ["-e", "RECOVERY_REMOTE=1"] : [],
    "backup",
    "backup",
    "recover",
    id
  ], { timeout: "2 hours" })
  yield* manage(
    "cd /restore-files; chown -R 1000:1000 .; find . -type d -exec chmod 0750 {} +; find . -type f -exec chmod 0640 {} +"
  )
  // Reapply volume permissions and verify the logins from the recovered kit before serving requests.
  yield* stack.up("postgres")
  yield* stack.compose(["run", "--rm", "-T", "provision"])
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const at = (file: string) => path.join(stack.root, file)
  yield* fs.makeDirectory(at("state/managed"), { recursive: true, mode: 0o700 }).pipe(
    Effect.mapError(() => unwritable("state/managed"))
  )
  yield* writeText(at("state/managed/recovered"), id)
  yield* fs.remove(at("state/scheduled-update.json"), { force: true }).pipe(
    Effect.mapError(() => unwritable("state/scheduled-update.json"))
  )
  yield* Console.log("Verified the cluster. Confirm the old host and workers are offline before starting services.")
})

/**
 * Enroll a recovery owner login on a restored snapshot.
 * @internal
 */
export const enrollRecovery = Effect.fnUntraced(function*(
  stack: Runtime,
  snapshot: string,
  username: string,
  password: Redacted.Redacted<string>
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const at = (file: string) => path.join(stack.root, file)
  const recovered = yield* fs.readFileString(at("state/managed/recovered")).pipe(
    Effect.mapError(() => unreadable("state/managed/recovered"))
  )
  if (!/^[a-f0-9]{64}$/.test(snapshot) || recovered !== snapshot) {
    return yield* new RecoveryRefused({ message: "Select the newly restored workspace.", reason: "Mismatch" })
  }

  yield* verifyRecoveredApp(stack.root, stack.project, snapshot)
  const request = Redacted.make(JSON.stringify({ snapshot, username, password: Redacted.value(password) }))
  // The credentials arrive on stdin, so nothing waits on the owner and the job gets the migration deadline.
  yield* awaitDocker(
    "compose run",
    stack.composeCommand(
      ["run", "--rm", "--no-deps", "-T", "migrate", "node", "apps/server/bundle/RecoverOwner.js"],
      true,
      request
    ),
    { timeout: "10 minutes", capture: false }
  ).pipe(Effect.mapError((error) =>
    error.reason === "Exit"
      ? new HostUsage({ message: "Check your new owner credentials. The cluster remains isolated." })
      : error
  ))

  // Never replay a provider rollback, routing token or an outbound credential from the lost host.
  for (const file of [
    "providers/settings.json",
    "provider-origin/storage",
    "managed/configuration.applied",
    "managed/configuration.pending",
    "managed/evidence/managed-storage",
    "managed/kit-saved",
    "managed/evidence/saved",
    "managed/updates.json",
    "managed/agent-busy"
  ]) yield* fs.remove(at("state/" + file), { force: true }).pipe(Effect.mapError(() => unwritable("state/" + file)))

  const source = yield* fs.readFileString(at(".env")).pipe(Effect.mapError(() => unreadable(".env")))
  const env = source.split("\n").filter((line) =>
    /^OS_(DOMAIN|NAME|ICON|HOME_SUBDOMAIN|UPDATE_FEED|UPDATE_CHANNEL|PORT|HTTPS|HTTPS_APPS|ROUTING)=/.test(line)
  )
  yield* writeText(at(".env"), [...env, "OS_UPDATE_MODE=notify", "OS_VALKEY=false", ""].join("\n"))
  yield* fs.remove(at("env/infrastructure.env"), { force: true }).pipe(
    Effect.mapError(() => unwritable("env/infrastructure.env"))
  )
  const values = Redacted.value(yield* readEnvironment(stack.root))
  yield* write(at("state/installation.json"), { project: stack.project, values })
  yield* writeText(at("state/managed/evidence/generation"), randomUUID(), 0o644)

  yield* stack.compose([
    "exec",
    "-T",
    "postgres",
    "psql",
    "-Xw",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-d",
    "workspace",
    "-c",
    "BEGIN; ALTER DATABASE workspace RESET workspace.isolated_restore; ALTER DATABASE workspace RESET workspace.restored_from; COMMIT;"
  ])
  yield* Console.log(
    "New owner verified. Reconnect services and repair apps individually. Save a new kit and snapshot."
  )
})

/**
 * Prompt for a new owner login on a restored workspace.
 * @internal
 */
export const recoverOwner = Effect.gen(function*() {
  const host = yield* installation
  const fs = yield* FileSystem.FileSystem
  const recovered = fs.exists("state/managed/recovered").pipe(
    Effect.mapError(() => unreadable("state/managed/recovered"))
  )
  if (!host.state || !(yield* recovered)) {
    return yield* new RecoveryRefused({
      message: "No restored workspace. Run envoyos recover first.",
      reason: "Missing"
    })
  }

  const snapshot = yield* fs.readFileString("state/managed/recovered").pipe(
    Effect.mapError(() => unreadable("state/managed/recovered"))
  )
  const username = yield* Prompt.String({ message: "New owner username" })
  const password = yield* Prompt.Hidden({ message: `New password, ${minimumPasswordLength} to 128 characters` })
  const confirm = yield* Prompt.Hidden({ message: "Repeat new password" })
  if (Redacted.value(confirm) !== Redacted.value(password)) {
    return yield* new HostUsage({ message: "The passwords differ. Enter the same new password twice." })
  }
  if (!(yield* Prompt.Confirm({ message: "Are the original host and all old workers offline?" }))) {
    return yield* new RecoveryRefused({ message: "Disconnect the original host first.", reason: "Unfenced" })
  }

  const stack = yield* runtime(host, host.state.current)
  yield* stack.up("postgres")
  yield* enrollRecovery(stack, snapshot, username, password).pipe(
    Effect.ensuring(stack.compose(["stop", "postgres"]).pipe(Effect.orDie))
  )
}).pipe(
  // The owner cancelled a prompt. Stop without printing a failure.
  Effect.catchTag("QuitError", () => Effect.interrupt)
)
