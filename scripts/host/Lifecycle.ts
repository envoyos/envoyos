/**
 * Keep the active slot until its replacement is healthy. Migration and restore operate on fresh volumes.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { releaseAction, releaseSchedule, releaseStatus } from "@envoyos/protocol/Installation"
import { Clock, Console, Effect, FileSystem, Redacted, Schema } from "effect"
import { constants, open } from "node:fs/promises"
import { get } from "node:http"

import { operatorHost } from "./AppOperator.ts"
import { reconcile, stopApplications } from "./AppReconcile.ts"
import { configure, prepared, saveEnvironment } from "./Configuration.ts"
import { inWindow } from "./Feed.ts"
import { candidate, effectiveHome, type Host, installation, type Slot, upgradeProblem, write } from "./Installation.ts"
import { capacity, freshVolume, recoverArchive, restored, restorePoint, snapshot } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"

type Request = typeof releaseAction.Type

// A stopped server must not block update checks or turn a completed request into a failure.
const reconcileApplications = Effect.fnUntraced(
  function*(host: Host) {
    const fs = yield* FileSystem.FileSystem
    if (!(yield* fs.exists("state/applications/" + host.config.project))) return

    yield* reconcile(yield* operatorHost(host.config.project, host.address?.domain ?? host.config.domain))
  },
  Effect.catch((error) => Console.error("Skipped application reconcile:", error))
)

const failedUpdate = Schema.fromJsonString(Schema.Struct({ version: Schema.String, at: Schema.Number }))

const scheduleFile = "state/scheduled-update.json"
const approval = Schema.Struct({ ...releaseSchedule.fields, from: Schema.String, digest: Schema.String })
const scheduled = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(scheduleFile))) return null
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(approval))(yield* fs.readFileString(scheduleFile))
})
const lastCheck = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists("checked.json"))) return null
  return yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Struct({ signed: Schema.String, at: Schema.Number }))
  )(yield* fs.readFileString("checked.json"))
})

const publish = Effect.fnUntraced(function*(message: string) {
  const host = yield* installation
  if (!host.active || !host.state) return
  yield* reconcileApplications(host)
  const last = yield* lastCheck
  const plan = yield* scheduled
  const next = last ? yield* host.verify(last.signed) : null
  const available = next && next.channel === host.config.channel && next.version !== host.active.version &&
      !upgradeProblem(host.active, next)
    ? next
    : null
  const status = yield* Schema.decodeUnknownEffect(releaseStatus)({
    channel: host.config.channel,
    mode: host.config.mode,
    scheduled: plan ? { version: plan.version, zone: plan.zone, hour: plan.hour, paused: plan.paused } : null,
    version: host.active.version,
    available: available?.version ?? null,
    checkedAt: last?.at ?? null,
    result: message,
    migrations: available ? available.migrations.length - host.active.migrations.length : 0
  })
  yield* write("control/status.json", status, 0o644)
})

const check = Effect.fnUntraced(function*(host: Host) {
  const next = yield* candidate(host)
  yield* write("checked.json", { signed: next.signed, at: yield* Clock.currentTimeMillis })
  const release = next.release
  yield* Console.log(JSON.stringify(
    {
      installed: host.active?.version ?? null,
      version: release.version,
      channel: release.channel,
      migrations: release.migrations.slice(host.active?.migrations.length ?? 0),
      revision: release.revision,
      images: release.images
    },
    null,
    2
  ))
  yield* publish("Checked for updates.")
  return next
})

const launch = Effect.fnUntraced(function*(original: Host, target: Slot, restoreId?: string) {
  const release = yield* original.validate(target)
  const host = original.state ? original : yield* prepared(original)
  if (!host.state) yield* saveEnvironment(host)

  const db = yield* runtime(host, target)
  yield* db.prepare
  if (!host.state) {
    if (restoreId) {
      const copy = yield* restored(host, restoreId, { ...target, volume: freshVolume(host) })
      yield* copy.db.start
      yield* write("state.json", { current: copy.current, previous: null })
    } else {
      yield* db.up("postgres")
      yield* db.compose("run", "--rm", "-T", "provision")
      yield* db.migrate
      yield* db.start
      yield* write("state.json", { current: target, previous: null })
    }
    return
  }
  const state = host.state
  const before = yield* runtime(host, state.current)
  const volume = freshVolume(host)
  yield* capacity(before)
  yield* before.checkPlatform(release.version, true)
  yield* Effect.gen(function*() {
    yield* before.stop
    const backup = yield* snapshot(before, state, restoreId)
    const copy = yield* restored(host, restoreId ?? backup, { ...target, volume })
    if (!restoreId) yield* copy.db.migrate
    yield* copy.db.start
    yield* write("state.json", { current: copy.current, previous: state.current })
  }).pipe(Effect.onError(() =>
    // Keep the failed copy for diagnosis. The owner removes it after review.
    Console.error("The new database volume " + volume + " was not activated. Remove it after review.").pipe(
      Effect.andThen(before.start),
      Effect.orDie
    )
  ))
})

const install = Effect.fnUntraced(function*(host: Host, next: Effect.Success<ReturnType<typeof candidate>>) {
  if (host.active?.version === next.release.version) return
  yield* launch(host, { signed: next.signed, volume: freshVolume(host) })
  yield* publish("Installed " + next.release.version + ".")
})

const deploy = Effect.fnUntraced(function*(host: Host, expected?: string) {
  const next = yield* check(host)
  if (expected && expected !== next.release.version) {
    return yield* Effect.fail("Channel changed. Review the new release before applying.")
  }
  yield* install(host, next)
})

// Each attempt stops the stack and copies the database, so automatic mode tries a version only once.
const automatic = Effect.fnUntraced(function*(host: Host) {
  const fs = yield* FileSystem.FileSystem
  const next = yield* check(host)
  const version = next.release.version
  const file = "state/failed-update.json"
  const failed = (yield* fs.exists(file))
    ? yield* fs.readFileString(file).pipe(Effect.flatMap(Schema.decodeUnknownEffect(failedUpdate)))
    : null

  if (failed?.version === version) {
    return yield* publish("Automatic update to " + version + " failed earlier. Apply it manually.")
  }

  yield* install(host, next).pipe(
    Effect.tapError(() =>
      Clock.currentTimeMillis.pipe(Effect.flatMap((at) => write(file, { version, at })), Effect.orDie)
    )
  )
})

/** @internal */
export type Action =
  Request |
  { action: "config"; mode: "validate" | "plan" | "apply" } |
  {
    action:
      | "plan"
      | "deploy"
      | "doctor"
      | "backup"
      | "rollback"
      | "restart"
      | "stop"
      | "start"
      | "bootstrap"
      | "kit"
  } |
  { action: "setup"; reopen: boolean } |
  { action: "recover"; id: string } |
  { action: "archive"; operation: "now" | "list" | "check" | "drill" } |
  { action: "restore"; id: string }

/** @internal */
export const operate = Effect.fnUntraced(function*(host: Host, request: Action) {
  switch (request.action) {
    case "config":
      yield* configure(host, request.mode)
      if (request.mode === "apply") yield* publish("Configuration applied.")
      return
    case "check":
      yield* check(host)
      return
    case "deploy":
      if (host.state) return yield* Effect.fail("Already installed. Use update plan or start.")
      yield* deploy(host)
      return yield* Console.log(
        Redacted.value(host.source).OWNER_SETUP_MODE === "protected"
          ? "Run envoyos bootstrap privately, then open https://" + effectiveHome(host) + "/auth?setup"
          : "Open https://" + effectiveHome(host) + "/ or https://console." +
            (host.address?.domain ?? host.config.domain) +
            "/ now. The first visitor can claim the workspace for 10 minutes from startup. " +
            "If the window closed, run envoyos setup --reopen."
      )
    case "restore":
      yield* launch(host, yield* restorePoint(host, request.id), request.id)
      return yield* publish("Restored " + request.id + ".")
  }
  if (!host.state || !host.active) return yield* Effect.fail("Run deploy first.")
  const state = host.state
  const current = state.current
  switch (request.action) {
    case "cancel": {
      const plan = yield* scheduled
      if (!plan || plan.version !== request.version) return yield* Effect.fail("Schedule changed. Refresh first.")
      const fs = yield* FileSystem.FileSystem
      yield* fs.remove(scheduleFile)
      return yield* publish("Update schedule cancelled. Normal channel policy resumed.")
    }
    case "schedule": {
      if (yield* scheduled) return yield* Effect.fail("Cancel the previous schedule first.")
      const { version, hour, zone } = request
      const plan = yield* Schema.decodeUnknownEffect(releaseSchedule)({ version, hour, zone, paused: false })
      yield* Effect.try({ try: () => inWindow(plan, 0), catch: () => "Unknown maintenance time zone." })
      const last = yield* lastCheck
      const release = last ? yield* host.verify(last.signed) : null
      if (
        !release || version !== release.version || release.channel !== host.config.channel ||
        version === host.active.version || upgradeProblem(host.active, release)
      ) {
        return yield* Effect.fail("Review the current release before scheduling.")
      }
      yield* write(scheduleFile, { ...plan, from: host.active.version, digest: sha256Hex(JSON.stringify(release)) })
      return yield* publish("Scheduled version " + version + ". Automatic updates are on hold.")
    }
    case "apply":
      if (yield* scheduled) return yield* Effect.fail("Cancel the scheduled update first.")
      return yield* deploy(host, request.version)
  }
  const db = yield* runtime(host, current)
  switch (request.action) {
    case "plan": {
      const proposed = yield* check(host)
      yield* db.checkPlatform(proposed.release.version)
      yield* capacity(db)
      return yield* Console.log("Migration history and disk capacity verified.")
    }
    case "rollback": {
      if (!state.previous) return yield* Effect.fail("No previous release.")
      const prior = yield* host.validate(state.previous)
      if (JSON.stringify(prior.migrations) !== JSON.stringify(host.active.migrations)) {
        return yield* Effect.fail("Schema history differs. Explicit restore required.")
      }
      const target = {
        ...state.previous,
        volume: current.volume
      }
      const old = yield* runtime(host, target)
      yield* db.checkPlatform(prior.version, true)
      yield* db.compose("stop", "agent")
      yield* old.start.pipe(Effect.onError(() => db.start.pipe(Effect.orDie)))
      yield* write("state.json", { current: target, previous: current })
      return yield* publish("Rolled back to " + prior.version + ".")
    }
    case "backup":
      yield* capacity(db)
      yield* db.checkPlatform(host.active.version, true)
      yield* db.stop.pipe(Effect.andThen(snapshot(db, state)), Effect.ensuring(db.start.pipe(Effect.orDie)))
      return
    case "stop":
      yield* stopApplications(host.config.project)
      return yield* db.compose("stop")
    case "restart":
      yield* stopApplications(host.config.project)
      yield* db.compose("stop")
      yield* db.start
      return yield* publish("Restarted.")
    case "start":
      yield* db.start
      return yield* publish("Started.")
    case "recover":
      return yield* recoverArchive(db, current.volume, request.id)
    case "archive":
      return yield* db.compose("run", "--rm", "-T", "--no-deps", "backup", "backup", request.operation)
    case "kit":
      return yield* db.kit
    case "setup":
    case "bootstrap":
      // An older agent treats unknown arguments as a request to start another queue consumer.
      yield* db.compose("exec", "-T", "agent", "sh", "-ec", "test \"$OS_INSTALL_METHOD\" = portable").pipe(
        Effect.mapError(() => "Use a running agent and Compose template from the matching EnvoyOS release.")
      )
      return yield* db.compose(
        "exec",
        "-T",
        "agent",
        "node",
        "/opt/agent.mjs",
        request.action,
        ...request.action === "setup" && request.reopen ? ["--reopen"] : []
      )
    case "doctor": {
      yield* db.compose("config", "--quiet")
      yield* db.compose("ps")
      yield* db.compose("exec", "-T", "server", "node", "apps/server/dist/Healthcheck.js")
      // Exercise the real loopback mapping, including older releases with a different edge image.
      const status = yield* Effect.callback<number, string>((resume, signal) => {
        const request = get({
          hostname: "127.0.0.1",
          port: host.config.port,
          path: "/auth",
          headers: { host: effectiveHome(host) },
          signal
        }, (response) => {
          response.resume()
          resume(Effect.succeed(response.statusCode ?? 0))
        })

        request.setTimeout(5000, () => request.destroy(new Error("Timeout")))
        request.on("error", () => resume(Effect.fail("Cannot reach /auth through the local edge.")))
      })
      if (status !== 200) return yield* Effect.fail("Local edge returned " + status + " for /auth.")

      return yield* Console.log("Healthy", host.active.version, effectiveHome(host))
    }
  }
})

/** @internal */
export const tick = Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) return yield* Effect.fail("Run deploy first.")
  const fs = yield* FileSystem.FileSystem
  const file = "control/request.json"
  if (yield* fs.exists(file)) {
    const handle = Effect.gen(function*() {
      // Keep the queue occupied until completion and inspect the same inode we read.
      const raw = yield* Effect.tryPromise(async () => {
        const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
        try {
          const info = await fd.stat()
          if (!info.isFile() || info.size > 2048) throw new Error("Invalid host request.")
          const buffer = Buffer.alloc(2049)
          const { bytesRead } = await fd.read(buffer)
          if (bytesRead !== info.size) throw new Error("Host request changed.")
          return buffer.toString("utf8", 0, bytesRead)
        } finally {
          await fd.close()
        }
      })
      const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(releaseAction))(raw)
      yield* operate(host, request)
    })
    yield* handle.pipe(
      Effect.onError(() => publish("Request failed. Check the host logs.").pipe(Effect.orDie)),
      Effect.ensuring(fs.remove(file, { force: true }).pipe(Effect.orDie))
    )
    return
  }
  yield* reconcileApplications(host)
  const now = yield* Clock.currentTimeMillis
  const plan = yield* scheduled
  if (plan) {
    if (host.active?.version === plan.version) {
      yield* fs.remove(scheduleFile)
      return yield* publish("Installed " + plan.version + ".")
    }
    if (plan.paused || !inWindow(plan, now)) return
    // Hold the approval before touching the stack. Even a crash must not repeat a migration.
    yield* write(scheduleFile, { ...plan, paused: true })
    return yield* Effect.gen(function*() {
      yield* publish("Rechecking scheduled version " + plan.version + ".")
      const next = yield* candidate(host)
      if (
        host.active?.version !== plan.from || next.release.version !== plan.version ||
        sha256Hex(JSON.stringify(next.release)) !== plan.digest
      ) {
        return yield* publish("Scheduled release changed. Cancel the schedule and review again.")
      }
      yield* write("checked.json", { signed: next.signed, at: now })
      yield* install(host, next)
      yield* fs.remove(scheduleFile)
      yield* publish("Installed " + plan.version + ".")
    }).pipe(
      Effect.onError(() =>
        publish("Scheduled installation paused. Check the host logs before trying again.").pipe(Effect.orDie)
      )
    )
  }
  for (const path of ["checked.json", "state/failed-check.json"]) {
    if (!(yield* fs.exists(path))) continue
    const { mtime } = yield* fs.stat(path)
    if (mtime._tag === "Some" && now - mtime.value.getTime() < 6 * 3600000) return
  }

  // The first scheduled check can fail before a verified release exists.
  const failed = Effect.gen(function*() {
    yield* write("state/failed-check.json", { at: now })
    yield* publish("Scheduled update failed. Check the host logs.")
  })

  yield* (host.config.mode === "auto" ? automatic(host) : check(host)).pipe(
    Effect.onError(() => failed.pipe(Effect.orDie))
  )
})
