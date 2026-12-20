/**
 * Local operator for the archive writer, independent verifier and quarantined restored cluster.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { runMigrations } from "@envoyos/database/migrations/Runner"
import { platformVersion } from "@envoyos/protocol/Version"
import * as Bundle from "@envoyos/recovery/archive/Bundle"
import { ArchiveError } from "@envoyos/recovery/archive/Encryption"
import * as Repository from "@envoyos/recovery/archive/Repository"
import * as Backup from "@envoyos/recovery/Backup"
import * as Health from "@envoyos/recovery/Health"
import { InventoryError } from "@envoyos/recovery/objects/Checkpoint"
import { database, identifier, RecoveryError } from "@envoyos/recovery/RecoveryPoint"
import * as Isolation from "@envoyos/recovery/restore/Isolation"
import * as Quarantine from "@envoyos/recovery/restore/Quarantine"
import * as Verification from "@envoyos/recovery/Verification"
import { RunId } from "@envoyos/sdk/Identifiers"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Config, Console, Effect, FileSystem, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { providerConfig } from "./config/ProviderOverlay.ts"

const id = Argument.String("id").pipe(Argument.withSchema(identifier))

const print = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  work.pipe(
    Effect.mapError((error) => {
      if (error instanceof RecoveryError || error instanceof Quarantine.QuarantineError) {
        return "Recovery refused: " + error.reason
      }
      if (error instanceof ArchiveError) return "Recovery could not " + error.step + " the archive."
      if (error instanceof ProviderError) return "Recovery storage failed: " + error.reason
      if (error instanceof InventoryError) return "Inventory " + error.reason + " " + error.ids.join(",")

      return "Recovery failed. Check credentials, repository, configuration and schema."
    }),
    Effect.flatMap((value) => Console.log(JSON.stringify(value ?? { ok: true })))
  )

const offline = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  print(
    Effect.gen(function*() {
      const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
      const history = yield* runMigrations("status", fixtures)

      if (history.pending.length) return yield* new RecoveryError({ reason: "Release" })

      return yield* work
    }).pipe(Effect.provide(Database.offline))
  )

const host = Effect.fnUntraced(function*(action: "create" | "rehearse", args: ReadonlyArray<string>) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const exit = yield* spawner.exitCode(ChildProcess.make("sh", [
    "infrastructure/backup/checks/operator.sh",
    action,
    ...args
  ], { stdout: "inherit", stderr: "inherit" }))

  if (exit !== 0) return yield* Effect.fail("Recovery job did not complete")
})

const status = () => print(Health.summary.pipe(Effect.provide(Database.layer)))

const backup = Command.make("backup").pipe(Command.withSubcommands([
  Command.make("status", {}, status),
  Command.make("list", {}, () => print(Health.list.pipe(Effect.provide(Database.layer)))),
  Command.make("inspect", { id }, ({ id }) => print(Health.inspect(id).pipe(Effect.provide(Database.layer)))),
  Command.make(
    "retention",
    {},
    () =>
      print(
        Effect.map(Health.summary, (row) => ({ oldestSeconds: row.backup_oldest_seconds })).pipe(
          Effect.provide(Database.layer)
        )
      )
  ),
  Command.make(
    "storage",
    {},
    () =>
      print(
        Effect.map(Health.summary, (row) => ({
          bytes: row.backup_bytes,
          count: row.backup_objects,
          free: row.backup_disk_free_bytes
        })).pipe(Effect.provide(Database.layer))
      )
  ),
  Command.make("create", {}, () => host("create", [])),
  Command.make("stage", {}, () => offline(Backup.stage().pipe(Effect.provide(StorageProvider.layer)))),
  Command.make("abandon", { id }, ({ id }) => offline(Backup.abandon(id))),
  Command.make("resume", { id }, ({ id }) =>
    offline(
      Repository.read(id).pipe(
        Effect.flatMap((point) => Backup.finish(id, point.database)),
        Effect.provide(StorageProvider.layer)
      )
    )),
  Command.make("finish", {
    id,
    fence: Argument.String("fence").pipe(Argument.withSchema(Schema.fromJsonString(database)))
  }, ({ id, fence }) => offline(Backup.finish(id, fence).pipe(Effect.provide(StorageProvider.layer)))),
  Command.make("observe", {
    input: Argument.String("input").pipe(Argument.withSchema(Schema.fromJsonString(Health.archive)))
  }, ({ input }) => offline(Health.record(input))),
  Command.make(
    "drill",
    {
      input: Argument.String("input").pipe(Argument.withSchema(Schema.fromJsonString(Verification.drill)))
    },
    ({ input }) =>
      offline(Verification.evidence(input).pipe(Effect.flatMap(Health.observe), Effect.provide(StorageProvider.layer)))
  ),
  Command.make("verify", { id }, ({ id }) => print(Verification.verify(id).pipe(Effect.provide(StorageProvider.layer))))
]))

const archived = <A, E, R>(work: Effect.Effect<A, E, R>) => print(work.pipe(Effect.provide(StorageProvider.layer)))

const recovery = Command.make("recovery").pipe(Command.withSubcommands([
  Command.make("points", {}, () => archived(Repository.list)),
  Command.make("inspect", { id }, ({ id }) => archived(Repository.read(id))),
  Command.make("plan", { id }, ({ id }) => archived(Effect.map(Repository.read(id), (point) => ({
    image: point.image,
    revision: point.revision,
    environment: point.environment,
    migration: point.migration,
    backupId: point.database.backupId,
    timeline: point.database.timeline,
    targetTime: point.database.targetTime,
    keyId: point.keyId,
    count: point.objects.count,
    bytes: point.objects.bytes
  })))),
  Command.make("doctor", {}, () => archived(Effect.gen(function*() {
    const names = yield* Repository.list
    const fs = yield* FileSystem.FileSystem
    const key = yield* Config.String("RECOVERY_PUBLIC_FILE")

    yield* fs.access(key)
    yield* Effect.forEach(names, Repository.read, { discard: true })

    return { signatures: names.length }
  }))),
  Command.make("unpack", { id, output: Argument.String("output") }, ({ id, output }) =>
    archived(
      Repository.read(id).pipe(Effect.flatMap((point) => Bundle.open(point, output)))
    )),
  Command.make("rehearse", { id }, ({ id }) => host("rehearse", [id])),
  Command.make(
    "prepare",
    { id },
    ({ id }) => offline(Isolation.prepare(id).pipe(Effect.provide(StorageProvider.layer)))
  ),
  Command.make("report", {}, () => offline(Quarantine.inspect())),
  Command.make("review", { id }, ({ id }) => offline(Quarantine.reviewConnection(id))),
  Command.make("reconcile", {
    id: Argument.String("id").pipe(Argument.withSchema(RunId)),
    key: Flag.String("key"),
    outcome: Flag.Literals("outcome", ["accepted", "absent"]),
    receipt: Flag.String("receipt-file")
  }, ({ id, key, outcome, receipt }) => offline(Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const proof = yield* fs.readFileString(receipt)

    return yield* Quarantine.reconcile(id, key, outcome, proof)
  }))),
  Command.make(
    "release",
    { id, held: Flag.Int("acknowledge-held") },
    ({ id, held }) => offline(Isolation.release(id, held))
  )
]))

Command.make("workspace").pipe(
  Command.withSubcommands([backup, recovery]),
  Command.run({ version: platformVersion }),
  Effect.provide([NodeServices.layer, providerConfig]),
  NodeRuntime.runMain
)
