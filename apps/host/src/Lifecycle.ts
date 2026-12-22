/**
 * Run an operator or control action against the installed core: configuration, deploy, restore, schedules,
 * rollback, backups and service control.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReleaseAction, ReleaseSchedule } from "@envoyos/protocol/Installation"
import { Clock, Console, Effect, Redacted, Schema } from "effect"
import { get } from "node:http"

import { stopApplications } from "./AppReconcile.ts"
import { configure } from "./Configuration.ts"
import {
  beginTransition,
  commitSlot,
  finishTransition,
  lastCheck,
  publish,
  reconcileApplications,
  releaseApproval,
  resumeCore,
  sameSchema,
  scheduled,
  scheduleFile
} from "./CoreRelease.ts"
import { check, install, launch, removeSchedule } from "./CoreUpdate.ts"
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
import { effectiveHome, type Host, installation, upgradeProblem } from "./Installation.ts"
import { capacity, recoverArchive, restorePoint, snapshot } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"
import { write } from "./StateFile.ts"

type Request = typeof ReleaseAction.Type

/**
 * An operator or control action on the installed core.
 * @internal
 */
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

/**
 * Run an operator or control action against the installation.
 * @internal
 */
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
      const plan = yield* Schema.decodeUnknownEffect(ReleaseSchedule)({ version, hour, zone, paused: false }).pipe(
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
  const stack = yield* runtime(host, current)
  switch (request.action) {
    case "plan": {
      const proposed = yield* check(host)
      yield* stack.checkPlatform(proposed.release.version)
      yield* capacity(stack)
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
      yield* stack.checkPlatform(prior.version, true)
      yield* beginTransition({ action: "rollback", version: prior.version, request: inode })

      yield* Effect.gen(function*() {
        yield* publish("Checking service health on version " + prior.version + ".", true)
        yield* stack.compose(["stop", "agent"])
        yield* old.start
        yield* write("state/failed-update.json", { version: stack.release.version, at: yield* Clock.currentTimeMillis })
        yield* commitSlot(state, { current: target, previous: current })
        yield* reconcileApplications(host)
      }).pipe(Effect.tapError(() => installation.pipe(Effect.flatMap(resumeCore))))

      yield* publish("Rolled back to " + prior.version + ".")
      return yield* finishTransition(inode)
    }
    case "backup":
      yield* capacity(stack)
      yield* stack.checkPlatform(host.active.version, true)
      yield* stack.stop.pipe(Effect.andThen(snapshot(stack, state)), Effect.ensuring(stack.start.pipe(Effect.orDie)))
      return
    case "stop":
      yield* stopApplications(host.config.project)
      yield* stack.compose(["stop"])
      // The public listener and tunnel run outside Compose. Stopping them frees ports 80 and 443.
      return yield* controlRouting(host.config.project, "stop")
    case "restart":
      yield* stopApplications(host.config.project)
      yield* stack.compose(["stop"])
      yield* controlRouting(host.config.project, "stop")
      yield* stack.start
      yield* controlRouting(host.config.project, "start")
      yield* reconcileApplications(host)
      return yield* publish("Restarted.")
    case "start":
      yield* stack.start
      yield* controlRouting(host.config.project, "start")
      yield* reconcileApplications(host)
      return yield* publish("Started.")
    case "recover":
      return yield* recoverArchive(stack, current.volume, request.id)
    case "archive":
      return yield* stack.compose(["run", "--rm", "-T", "--no-deps", "backup", "backup", request.operation], {
        timeout: "2 hours"
      })
    case "kit":
      return yield* stack.kit
    case "setup":
    case "bootstrap":
      // An older agent treats unknown arguments as a request to start another queue consumer.
      yield* stack.compose(["exec", "-T", "agent", "sh", "-ec", "test \"$OS_INSTALL_METHOD\" = portable"]).pipe(
        Effect.mapError(() =>
          new HostPrecondition({
            message: "Use a running agent and Compose template from the matching EnvoyOS release.",
            next: "Run envoyos start, then retry."
          })
        )
      )
      return yield* stack.compose([
        "exec",
        "-T",
        "agent",
        "node",
        "/opt/agent.mjs",
        request.action,
        ...request.action === "setup" && request.reopen ? ["--reopen"] : []
      ])
    case "doctor": {
      yield* stack.compose(["config", "--quiet"])
      yield* stack.compose(["ps"])
      yield* stack.compose(["exec", "-T", "server", "node", "apps/server/bundle/Healthcheck.js"])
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
