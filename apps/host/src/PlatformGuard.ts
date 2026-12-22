/**
 * Coordinate the CLI and agent across containers sharing the managed installation directory.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Config, Effect, FileSystem, Schema } from "effect"

import { admitPool, Deployment } from "./AppCompose.ts"
import { readSigned } from "./AppRelease.ts"
import { active } from "./AppState.ts"
import { compatible } from "./Feed.ts"
import {
  HostBusy,
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  RecoveryRefused,
  ReleaseRejected
} from "./HostError.ts"
import { Version } from "./Manifest.ts"
import { writeText } from "./StateFile.ts"

const hold = "platform-hold"
const busy = "agent-busy"

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const present = (file: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    return yield* fs.exists(file)
  }).pipe(Effect.mapError(() => unreadable(file)))

/**
 * Run work unless the platform writer holds the host, marking the agent busy meanwhile.
 * @internal
 */
export const withAgentSlot = Effect.fnUntraced(function*<E, R>(work: Effect.Effect<void, E, R>) {
  const fs = yield* FileSystem.FileSystem
  // Publish intent before reading the other writer's marker. At most one side passes both checks.
  yield* writeText(busy, "busy")
  yield* Effect.gen(function*() {
    if (yield* present(hold)) {
      const until = Number(yield* fs.readFileString(hold).pipe(Effect.mapError(() => unreadable(hold))))
      if (until > (yield* Clock.currentTimeMillis)) return
    }
    yield* work
  }).pipe(Effect.ensuring(fs.remove(busy, { force: true }).pipe(Effect.orDie)))
})

/**
 * Check a platform target and, with `freeze`, hold app changes and wait for the agent to go idle.
 * @internal
 */
export const checkPlatform = Effect.fnUntraced(function*(version: string, freeze: boolean) {
  const fs = yield* FileSystem.FileSystem
  const project = yield* Config.NonEmptyString("PROJECT").pipe(
    Effect.mapError(() => new HostUsage({ message: "Set PROJECT to the installation's Compose project." }))
  )
  if (!Schema.is(Version)(version) || !Schema.is(Deployment.fields.project)(project)) {
    return yield* new HostUsage({ message: "Invalid platform target." })
  }
  if (freeze) {
    yield* writeText(hold, String((yield* Clock.currentTimeMillis) + 180000))
    for (let second = 0; second < 60 && (yield* present(busy)); second++) yield* Effect.sleep("1 second")
  }
  const root = "state/applications/" + project
  yield* Effect.gen(function*() {
    if (
      (freeze && (yield* present(busy))) || (yield* present("updating.json")) ||
      (yield* present("domain.pending")) ||
      (yield* present("/exchange/in/request"))
    ) {
      return yield* new HostBusy({
        message: "Wait for the current application operation to finish.",
        operation: "application"
      })
    }
    if (!(yield* present(root))) return
    for (const id of yield* fs.readDirectory(root).pipe(Effect.mapError(() => unreadable(root)))) {
      if (!Schema.is(Deployment.fields.id)(id)) continue
      const path = root + "/" + id
      if (yield* present(path + "/pending")) {
        return yield* new HostPrecondition({
          message: "An application deployment is pending.",
          next: "Finish the pending application deployment first."
        })
      }
      const current = yield* active(path)
      if (!current) continue
      const { release } = yield* readSigned(current.dir + "/release.json")
      if (Boolean(current.app.static) !== (release.manifest.profile === "static")) {
        return yield* new RecoveryRefused({
          message: "Restore the deployment kit matching this application.",
          reason: "Mismatch"
        })
      }
      if (release.manifest.profile !== "static") yield* admitPool(path, release.manifest.database)
      if (!compatible(release, version)) {
        return yield* new ReleaseRejected({
          message: current.app.slug + " does not support EnvoyOS " + version + ".",
          reason: "Version"
        })
      }
    }
  }).pipe(Effect.onError(() => freeze ? fs.remove(hold, { force: true }).pipe(Effect.orDie) : Effect.void))
})
