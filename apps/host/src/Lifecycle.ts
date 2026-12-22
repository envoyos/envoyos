/**
 * Keep the active slot until its replacement is healthy. Migration and restore operate on fresh volumes.
 * @stability unstable
 * @since 0.0.1
 */
import { releaseAction, releaseSchedule } from "@envoyos/protocol/Installation"
import { Clock, Console, Effect, FileSystem, Redacted, Schema } from "effect"
import { get } from "node:http"

import { stopApplications } from "./AppReconcile.ts"
import { configure, prepared, saveEnvironment } from "./Configuration.ts"
import {
  beginTransition,
  commitSlot,
  finishTransition,
  lastCheck,
  publish,
  readRequest,
  reconcileApplications,
  releaseApproval,
  removeRequest,
  requestFile,
  resumeCore,
  sameSchema,
  scheduled,
  scheduleFile
} from "./CoreRelease.ts"
import { controlRouting } from "./DomainProxy.ts"
import { inWindow } from "./Feed.ts"
import {
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  ReleaseRejected,
  RemoteUnavailable,
  ReviewChanged
} from "./HostError.ts"
import { candidate, effectiveHome, type Host, installation, type Slot, upgradeProblem, write } from "./Installation.ts"
import { capacity, freshVolume, recoverArchive, restored, restorePoint, snapshot } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"
import { pruneAfterBackup, retire } from "./Volumes.ts"

type Request = typeof releaseAction.Type

const failedUpdate = Schema.fromJsonString(Schema.Struct({ version: Schema.String, at: Schema.Number }))

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const removeSchedule = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  yield* fs.remove(scheduleFile)
}).pipe(
  Effect.mapError(() =>
    new HostStateInvalid({
      message: "Cannot remove " + scheduleFile + " in the installation directory.",
      file: scheduleFile
    })
  )
)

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

const launch = Effect.fnUntraced(
  function*(original: Host, target: Slot, restoreId?: string, request: string | null = null) {
    const release = yield* original.validate(target)
    const host = original.state ? original : yield* prepared(original)
    if (!host.state) yield* saveEnvironment(host)

    if (request) {
      yield* publish("Preparing signed images and checking capacity for version " + release.version + ".", true)
    }

    const db = yield* runtime(host, target)
    yield* db.prepare

    if (!host.state) {
      if (restoreId) {
        const copy = yield* restored(host, restoreId, { ...target, volume: freshVolume(host) })
        yield* copy.db.start
        yield* write("state.json", { current: copy.current, previous: null })
      } else {
        yield* db.up("postgres")
        yield* db.compose(["run", "--rm", "-T", "provision"])
        yield* db.migrate
        yield* db.start
        yield* write("state.json", { current: target, previous: null })
      }
      return yield* reconcileApplications(host)
    }

    const state = host.state
    const before = yield* runtime(host, state.current)
    const volume = restoreId ? freshVolume(host) : target.volume

    yield* capacity(before)
    yield* before.checkPlatform(release.version, true)
    yield* beginTransition({ action: restoreId ? "restore" : "update", version: release.version, request })

    yield* Effect.gen(function*() {
      yield* before.retainImages
      yield* publish("Stopping services to verify a database backup.", true)
      yield* before.stop

      const backup = yield* snapshot(before, state, restoreId)
      yield* publish("Restoring the verified backup on a fresh volume.", true)
      const copy = yield* restored(host, restoreId ?? backup, { ...target, volume })

      if (!restoreId) {
        yield* publish("Migrating the database copy for version " + release.version + ".", true)
        yield* copy.db.migrate
      }

      yield* publish("Checking service health on version " + release.version + ".", true)
      yield* copy.db.start
      yield* commitSlot(state, { current: copy.current, previous: state.current })
      yield* reconcileApplications(host)
    }).pipe(
      Effect.tapError(() =>
        Console.error(
          "Kept database volume " + volume + " for review. envoyos volumes prune removes it after 7 days."
        ).pipe(
          Effect.andThen(retire([volume], "failed-update")),
          Effect.andThen(installation),
          Effect.flatMap(resumeCore)
        )
      )
    )
  }
)

const install = Effect.fnUntraced(
  function*(host: Host, next: Effect.Success<ReturnType<typeof candidate>>, request: string | null = null) {
    if (host.active?.version === next.release.version) return

    yield* launch(host, { signed: next.signed, volume: freshVolume(host) }, undefined, request)
    yield* publish("Installed " + next.release.version + ".")
    if (host.state) yield* finishTransition(request)
  }
)

// Each attempt stops the stack and copies the database, so automatic mode tries a version only once.
const automatic = Effect.fnUntraced(function*(host: Host) {
  const fs = yield* FileSystem.FileSystem
  const next = yield* check(host)
  const version = next.release.version
  const file = "state/failed-update.json"
  const failed = (yield* fs.exists(file).pipe(Effect.mapError(() => unreadable(file))))
    ? yield* fs.readFileString(file).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(failedUpdate)),
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the failed update record.", file }))
    )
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
  { action: "apply"; version: string; approval?: undefined } |
  { action: "schedule"; version: string; hour: number; zone: string; approval?: undefined } |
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
export const operate = Effect.fnUntraced(function*(host: Host, request: Action, inode: string | null = null) {
  switch (request.action) {
    case "config":
      yield* configure(host, request.mode)
      if (request.mode !== "apply") return
      // Apply can change the domain, so reconcile against the saved settings.
      yield* reconcileApplications(yield* installation)
      return yield* publish("Configuration applied.")
    case "check":
      yield* check(host)
      return
    case "deploy":
      if (host.state) return yield* new HostUsage({ message: "Already installed. Use update plan or start." })
      yield* install(host, yield* check(host))
      return yield* Console.log(
        Redacted.value(host.source).OWNER_SETUP_MODE !== "browser"
          ? "Run envoyos bootstrap privately, then open https://" + effectiveHome(host) + "/auth?setup"
          : "Open https://" + effectiveHome(host) + "/ or https://console." +
            (host.address?.domain ?? host.config.domain) +
            "/ now. The first visitor can claim the workspace for 10 minutes from startup. " +
            "If the window closed, run envoyos setup --reopen."
      )
    case "restore":
      yield* launch(host, yield* restorePoint(host, request.id), request.id)
      yield* publish("Restored " + request.id + ".")
      if (host.state) yield* finishTransition(null)
      return
  }
  if (!host.state || !host.active) {
    return yield* new HostPrecondition({ message: "This host has no installed release.", next: "Run envoyos deploy." })
  }
  const state = host.state
  const current = state.current
  switch (request.action) {
    case "cancel": {
      const plan = yield* scheduled
      if (!plan || plan.version !== request.version) {
        return yield* new ReviewChanged({ message: "Schedule changed. Refresh first." })
      }
      yield* removeSchedule
      return yield* publish("Update schedule cancelled. Normal channel policy resumed.")
    }
    case "apply":
    case "schedule": {
      if (yield* scheduled) {
        return yield* new HostPrecondition({
          message: "Another update is already scheduled.",
          next: "Cancel the previous schedule first."
        })
      }

      const { version } = request
      const last = yield* lastCheck
      const release = last ? yield* host.verify(last.signed) : null
      if (
        !release || version !== release.version || release.channel !== host.config.channel ||
        version === host.active.version || upgradeProblem(host.active, release)
      ) {
        return yield* new ReviewChanged({ message: "Review the current release first." })
      }

      const digest = releaseApproval(host.active, release)
      if (request.approval && request.approval !== digest) {
        return yield* new ReviewChanged({ message: "Review the latest release." })
      }

      if (request.action === "apply") {
        const next = yield* check(host)

        if (releaseApproval(host.active, next.release) !== digest) {
          return yield* new ReviewChanged({ message: "Channel changed. Review the new release before applying." })
        }

        return yield* install(host, next, inode)
      }

      const { hour, zone } = request
      const plan = yield* Schema.decodeUnknownEffect(releaseSchedule)({ version, hour, zone, paused: false }).pipe(
        Effect.mapError(() => new HostUsage({ message: "Choose an hour from 0 to 23 and a maintenance time zone." }))
      )
      yield* Effect.try({
        try: () => inWindow(plan, 0),
        catch: () => new HostUsage({ message: "Unknown maintenance time zone." })
      })

      yield* write(scheduleFile, { ...plan, from: host.active.version, digest })
      return yield* publish("Scheduled version " + version + ". Automatic updates are on hold.")
    }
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
      if (yield* scheduled) {
        return yield* new HostPrecondition({
          message: "An update is scheduled.",
          next: "Cancel the scheduled update first."
        })
      }
      if (!state.previous) return yield* new HostStateInvalid({ message: "No previous release.", file: "state.json" })
      const prior = yield* host.validate(state.previous)

      if (
        "approval" in request &&
        (request.version !== prior.version || request.approval !== releaseApproval(host.active, prior))
      ) {
        return yield* new ReviewChanged({ message: "Review the previous release again." })
      }
      if (!sameSchema(host.active, prior)) {
        return yield* new ReleaseRejected({
          message: "Schema history differs. Explicit restore required.",
          reason: "Mismatch"
        })
      }
      const target = {
        ...state.previous,
        volume: current.volume
      }
      const old = yield* runtime(host, target)
      yield* db.checkPlatform(prior.version, true)
      yield* beginTransition({ action: "rollback", version: prior.version, request: inode })

      yield* Effect.gen(function*() {
        yield* publish("Checking service health on version " + prior.version + ".", true)
        yield* db.compose(["stop", "agent"])
        yield* old.start
        yield* write("state/failed-update.json", { version: db.release.version, at: yield* Clock.currentTimeMillis })
        yield* commitSlot(state, { current: target, previous: current })
        yield* reconcileApplications(host)
      }).pipe(Effect.tapError(() => installation.pipe(Effect.flatMap(resumeCore))))

      yield* publish("Rolled back to " + prior.version + ".")
      return yield* finishTransition(inode)
    }
    case "backup":
      yield* capacity(db)
      yield* db.checkPlatform(host.active.version, true)
      yield* db.stop.pipe(Effect.andThen(snapshot(db, state)), Effect.ensuring(db.start.pipe(Effect.orDie)))
      return
    case "stop":
      yield* stopApplications(host.config.project)
      yield* db.compose(["stop"])
      // The public listener and tunnel run outside Compose. Stopping them frees ports 80 and 443.
      return yield* controlRouting(host.config.project, "stop")
    case "restart":
      yield* stopApplications(host.config.project)
      yield* db.compose(["stop"])
      yield* controlRouting(host.config.project, "stop")
      yield* db.start
      yield* controlRouting(host.config.project, "start")
      yield* reconcileApplications(host)
      return yield* publish("Restarted.")
    case "start":
      yield* db.start
      yield* controlRouting(host.config.project, "start")
      yield* reconcileApplications(host)
      return yield* publish("Started.")
    case "recover":
      return yield* recoverArchive(db, current.volume, request.id)
    case "archive":
      return yield* db.compose(["run", "--rm", "-T", "--no-deps", "backup", "backup", request.operation], {
        timeout: "2 hours"
      })
    case "kit":
      return yield* db.kit
    case "setup":
    case "bootstrap":
      // An older agent treats unknown arguments as a request to start another queue consumer.
      yield* db.compose(["exec", "-T", "agent", "sh", "-ec", "test \"$OS_INSTALL_METHOD\" = portable"]).pipe(
        Effect.mapError(() =>
          new HostPrecondition({
            message: "Use a running agent and Compose template from the matching EnvoyOS release.",
            next: "Run envoyos start, then retry."
          })
        )
      )
      return yield* db.compose([
        "exec",
        "-T",
        "agent",
        "node",
        "/opt/agent.mjs",
        request.action,
        ...request.action === "setup" && request.reopen ? ["--reopen"] : []
      ])
    case "doctor": {
      yield* db.compose(["config", "--quiet"])
      yield* db.compose(["ps"])
      yield* db.compose(["exec", "-T", "server", "node", "apps/server/bundle/Healthcheck.js"])
      // Exercise the real loopback mapping, including older releases with a different edge image.
      const url = "http://127.0.0.1:" + host.config.port + "/auth"
      const status = yield* Effect.callback<number, RemoteUnavailable>((resume, signal) => {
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
        request.on(
          "error",
          () =>
            resume(Effect.fail(new RemoteUnavailable({ message: "Cannot reach /auth through the local edge.", url })))
        )
      })
      if (status !== 200) {
        return yield* new RemoteUnavailable({ message: "Local edge returned " + status + " for /auth.", url, status })
      }

      return yield* Console.log("Healthy", host.active.version, effectiveHome(host))
    }
  }
})

/** @internal */
export const tick = Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) {
    return yield* new HostPrecondition({ message: "This host has no installed release.", next: "Run envoyos deploy." })
  }
  const fs = yield* FileSystem.FileSystem
  if (yield* resumeCore(host)) return

  if (yield* fs.exists(requestFile).pipe(Effect.mapError(() => unreadable(requestFile)))) {
    const request = yield* readRequest.pipe(
      Effect.tapError(() =>
        fs.remove(requestFile, { force: true }).pipe(
          Effect.mapError(() =>
            new HostStateInvalid({ message: "Cannot remove the rejected control request.", file: requestFile })
          )
        )
      )
    )
    if (!request) return

    const { payload, inode } = request

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(releaseAction))(payload).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "The control request is not a known host action.", file: requestFile })
      ),
      Effect.flatMap((request) => operate(host, request, inode)),
      Effect.tapError(() => publish("Request failed. Check the host logs.")),
      Effect.ensuring(removeRequest(inode).pipe(Effect.orDie))
    )
  }

  yield* pruneAfterBackup(host)
  const now = yield* Clock.currentTimeMillis
  const plan = yield* scheduled
  if (plan) {
    if (host.active?.version === plan.version) {
      yield* removeSchedule
      return yield* publish("Installed " + plan.version + ".")
    }
    if (plan.paused) return
    // The schedule file is host state, so a zone the runtime does not know fails this tick instead of throwing.
    const due = yield* Effect.try({
      try: () => inWindow(plan, now),
      catch: () =>
        new HostStateInvalid({ message: "The scheduled update has an unknown time zone.", file: scheduleFile })
    })
    if (!due) return
    // Hold the approval before touching the stack. Even a crash must not repeat a migration.
    yield* write(scheduleFile, { ...plan, paused: true })
    return yield* Effect.gen(function*() {
      yield* publish("Rechecking scheduled version " + plan.version + ".")
      const next = yield* candidate(host)
      if (
        host.active?.version !== plan.from || next.release.version !== plan.version ||
        releaseApproval(host.active, next.release) !== plan.digest
      ) {
        return yield* publish("Scheduled release changed. Cancel the schedule and review again.")
      }
      yield* write("checked.json", { signed: next.signed, at: now })
      yield* install(host, next)
      yield* removeSchedule
      yield* publish("Installed " + plan.version + ".")
    }).pipe(
      Effect.onError(() =>
        publish("Scheduled installation paused. Check the host logs before trying again.").pipe(Effect.orDie)
      )
    )
  }
  for (const path of ["checked.json", "state/failed-check.json"]) {
    if (!(yield* fs.exists(path).pipe(Effect.mapError(() => unreadable(path))))) continue
    const { mtime } = yield* fs.stat(path).pipe(Effect.mapError(() => unreadable(path)))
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
