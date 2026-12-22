/**
 * Single consumer for the installation's private queue. The web process has no access to Docker or deployment state.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { unseal } from "@envoyos/applications/Envelope"
import { secretHex } from "@envoyos/crypto/Random"
import { Agent, type Receipt, Ticket } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import { pendingDomain } from "@envoyos/protocol/Domains"
import { UpdateRequest } from "@envoyos/protocol/Updates"
import { platformVersion } from "@envoyos/protocol/Version"
import {
  Clock,
  Config,
  ConfigProvider,
  Console,
  Effect,
  FileSystem,
  type Path,
  Schedule,
  Schema,
  Semaphore
} from "effect"

import { operatorHost } from "./AppOperator.ts"
import { points, runPoint } from "./AppPoints.ts"
import { catalog } from "./AppReview.ts"
import { wakeSleeping } from "./AppSleep.ts"
import { expireKit, runKit } from "./BrowserKit.ts"
import { containerUsage, diagnostics, setResources } from "./DiagnosticsHost.ts"
import { docker } from "./Docker.ts"
import { domainStatus, recoverDomain, resumeDomain, runDomain } from "./Domains.ts"
import {
  DockerFailed,
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  isHostError,
  RecoveryRefused,
  ReviewChanged
} from "./HostError.ts"
import { providers, recoverProviders, runConfiguration } from "./HostProviders.ts"
import { writeText } from "./Installation.ts"
import { invalidateKit, kitStatus } from "./Kit.ts"
import { inspectManaged, perform } from "./ManagedApps.ts"
import { checkPlatform, withAgentSlot } from "./PlatformGuard.ts"
import { verifyRecoveredApp } from "./RecoveredApp.ts"
import { blockRestore, restoreReceipts } from "./RestoreState.ts"
import { currentAddress, setup, verifySetup } from "./Setup.ts"
import { keepTicking } from "./Ticks.ts"
import { maintenance, readUpdates, update } from "./Updates.ts"

const inbox = "/exchange/in/request"
const out = "/exchange/out/"
const keyFile = out + "key"
const status = out + "status.json"
const initial = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const project = yield* Config.NonEmptyString("PROJECT")
  yield* recoverDomain(project)
  let domain = (yield* currentAddress).domain
  yield* fs.chmod("/exchange/in", 0o733)
  yield* fs.chmod(".", 0o700)
  yield* fs.remove("platform-hold", { force: true })
  yield* fs.remove("agent-busy", { force: true })
  if (!(yield* fs.exists(keyFile))) yield* fs.writeFileString(keyFile, secretHex(), { flag: "wx", mode: 0o644 })
  const key = yield* fs.readFileString(keyFile)
  const apps = yield* catalog
  let state: typeof Agent.Type = (yield* fs.exists(status))
    ? yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Agent))(yield* fs.readFileString(status))
    : { at: 0, domain, catalog: apps, review: null, managed: [], capacity: 0, history: [] }
  const syncDomain = Effect.gen(function*() {
    domain = (yield* currentAddress).domain
    const change = yield* domainStatus
    state = { ...state, domain, setup: yield* setup, ...(change ? { domainChange: change } : {}) }
  })
  yield* syncDomain
  if (
    !(yield* fs.exists("evidence/generation")) ||
    (state.updates?.platform && state.updates.platform !== platformVersion)
  ) yield* invalidateKit

  // The operator host admits only process services in requests, so status writes carry their own file services.
  const files = yield* Effect.context<FileSystem.FileSystem | Path.Path>()
  const statusLock = Semaphore.makeUnsafe(1)
  const publish = (receipt?: typeof Receipt.Type) => statusLock.withPermits(1)(Effect.gen(function*() {
    const at = yield* Clock.currentTimeMillis
    const history = receipt
      ? [receipt, ...state.history.filter((row) => row.id !== receipt.id)].slice(0, 100)
      : state.history
    state = { ...state, at, history, catalog: apps }
    yield* writeText(status, JSON.stringify(state), 0o644).pipe(Effect.provideContext(files))
  }))
  const refresh = Effect.gen(function*() {
    yield* recoverDomain(project)
    yield* recoverProviders(project)
    yield* resumeDomain(yield* operatorHost(project, domain, true))
    yield* syncDomain
    const host = yield* operatorHost(project, domain, true)
    state = { ...state, providers: yield* providers(host) }
    const usage = yield* containerUsage
    const info = yield* inspectManaged(host, usage)
    state = { ...state, ...info, kit: yield* kitStatus, updates: yield* readUpdates }
    state = { ...state, points: yield* points(host), restores: yield* restoreReceipts(project) }
    state = { ...state, diagnostics: yield* diagnostics(host, info.managed, usage) }
  })
  let next = 0
  let coldRetries = 0
  const tick = Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    if (!(yield* fs.exists(inbox))) {
      yield* expireKit
      if (now >= next) {
        next = now + (state.providers?.runtime?.refreshSeconds ?? 60) * 1000
        yield* Effect.gen(function*() {
          yield* refresh
          if (pendingDomain(state.domainChange)) {
            next = now + 20000
            return
          }
          const host = yield* operatorHost(project, domain, true)
          const outcome = yield* Effect.result(maintenance(host, state))
          if (outcome._tag === "Failure" || outcome.success) {
            state = { ...state, review: null }
            yield* refresh
          } else state = { ...state, updates: yield* readUpdates }
          if (outcome._tag === "Failure") {
            yield* Effect.logWarning("Application maintenance paused. Check the update plan.")
          }
        }).pipe(
          Effect.catch(() => {
            if (!state.diagnostics && coldRetries++ < 4) next = now + 5000
            return Effect.logWarning("Could not refresh application host. Check enrollment and maintenance status.")
          })
        )
        yield* publish()
      }
      return
    }
    const info = yield* fs.lstat(inbox)
    const decoded = yield* Effect.gen(function*() {
      if (info.type !== "File" || Number(info.size) > 500_000) {
        return yield* new HostStateInvalid({ message: "Invalid request file.", file: inbox })
      }
      const encrypted = yield* fs.readFileString(inbox)
      const text = yield* Effect.try(() => unseal(key, encrypted))
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Ticket))(text, { onExcessProperty: "error" })
    }).pipe(Effect.result)
    if (decoded._tag === "Failure") {
      yield* Effect.logWarning("Rejected invalid application request.")
      return yield* fs.remove(inbox)
    }
    const ticket = decoded.success
    const { id, owner, request, at } = ticket
    const previous = state.history.find((row) => row.id === id)
    if (previous && previous.phase !== "running") return yield* fs.remove(inbox)
    const action = request.action +
      (request.action === "domain" || request.action === "archive" ?
        " " + request.step :
        request.action === "configuration"
        ? " " +
          (request.edit.action === "provider" ? request.edit.provider + " " + request.edit.mode : request.edit.action)
        : "slug" in request
        ? " " + request.slug
        : request.action === "apply"
        ? " " + (state.review?.slug ?? "")
        : "")
    const receipt = { id, at, owner, action }
    const progress = (message: string) => publish({ ...receipt, phase: "running", message })
    const result = yield* Effect.gen(function*() {
      if (!previous && (now - at > 90000 || at > now + 5000)) {
        return yield* new ReviewChanged({ message: "Request expired. Review again." })
      }
      // Rejecting a replacement descriptor must not leave the previous approval on screen.
      if (request.action === "review") state = { ...state, review: null }
      yield* progress("Checking the installation")
      yield* publish().pipe(Effect.repeat(Schedule.spaced("15 seconds")), Effect.forkScoped)
      const slug = request.action === "apply" ? state.review?.slug : "slug" in request ? request.slug : undefined
      if (
        slug && request.action !== "repairRestore" && request.action !== "restore" && request.action !== "export" &&
        (yield* restoreReceipts(project)).some((item) => item.slug === slug && restoreActive(item.stage))
      ) {
        return yield* new RecoveryRefused({ message: "Finish the existing restore first.", reason: "InProgress" })
      }
      yield* recoverProviders(project)
      const host = yield* operatorHost(project, domain, true)
      if (request.action === "domain") {
        state = { ...state, review: null }
        if (request.step === "activate" || request.step === "confirm") yield* invalidateKit
        const transition = yield* Effect.result(runDomain(host, owner, request))
        yield* syncDomain
        next = 0
        if (transition._tag === "Failure") return yield* Effect.fail(transition.failure)
        return
      }
      if (pendingDomain(yield* domainStatus)) {
        return yield* new HostPrecondition({
          message: "A domain change is pending.",
          next: "Confirm or cancel the domain change first."
        })
      }
      if (request.action === "kit" || request.action === "confirmKit") {
        yield* runKit(request, id, owner)
        state = { ...state, kit: yield* kitStatus }
        return
      }
      if (request.action === "archive") {
        if (previous) {
          return yield* new HostPrecondition({
            message: "The backup operation was interrupted.",
            next: "Check the backup reports before starting again."
          })
        }

        const step = request.step
        yield* progress(
          {
            now: "Saving a recovery point",
            check: "Reading and checking the archive",
            drill: "Restoring and checking an isolated copy",
            replicate: "Copying and verifying the off-site archive"
          }[step]
        )

        const backup = yield* host.backup
        yield* docker(["exec", backup, "sh", "/maintenance/backup.sh", step]).pipe(
          Effect.mapError((error) =>
            new DockerFailed({
              message: "Backup operation failed or another operation is running. Check the latest report and retry.",
              command: error.command,
              reason: error.reason,
              exitCode: error.exitCode
            })
          )
        )
        return
      }

      const instrumented = {
        ...host,
        request: Effect.fnUntraced(function*(body: object) {
          if ("action" in body && body.action === "progress" && "step" in body) {
            yield* progress(
              body.step === 1
                ? "Applying migrations and starting the app"
                : body.step === 2
                ? "Checking the public address"
                : "Activating the app"
            ).pipe(
              Effect.mapError(() =>
                new HostStateInvalid({ message: "Cannot record the request progress.", file: status })
              )
            )
          }
          return yield* host.request(body)
        })
      }
      if (
        !["scan", "review", "decline", "export"].includes(request.action) &&
        (request.action !== "configuration" || request.edit.action !== "provider" || request.edit.mode !== "test")
      ) yield* invalidateKit
      if (Schema.is(UpdateRequest)(request)) {
        yield* update(instrumented, state, request)
        return
      }
      if (request.action === "configuration") {
        yield* runConfiguration(instrumented, request, progress, !!previous)
        state = { ...state, providers: yield* providers(host) }
        next = now + (state.providers?.runtime?.refreshSeconds ?? 60) * 1000
        return
      }
      if (request.action === "resources") return yield* setResources(instrumented, request)
      if (request.action === "snapshot" || request.action === "restore" || request.action === "repairRestore") {
        return yield* runPoint(instrumented, request, id, (current) => {
          state = { ...state, restores: [current, ...(state.restores ?? []).filter((item) => item.id !== current.id)] }
          return progress("Recovering apps. " + current.stage)
        })
      }
      if (request.action === "apply") yield* progress("Verifying the release, resources and HTTPS route")
      const review = yield* perform(instrumented, request, state, !!previous)
      state = { ...state, review }
    }).pipe(Effect.scoped, Effect.result)
    const failed = result._tag === "Failure"
    if (failed && (request.action === "restore" || request.action === "repairRestore")) {
      yield* blockRestore(project, request.id, request.action === "restore" ? id : request.ticket, now)
      state = { ...state, restores: yield* restoreReceipts(project) }
    }
    if (failed && !isHostError(result.failure) && typeof result.failure !== "string") {
      yield* Effect.logError("Host request failed", result.failure)
    }
    const message = failed
      ? isHostError(result.failure)
        ? result.failure.message
        // 16.8: groups that still fail with a string keep their sentence until the close-out converts them.
        : typeof result.failure === "string"
        ? result.failure
        : "The host could not complete this operation. Check the application and host logs."
      : "Completed"
    yield* refresh.pipe(Effect.catch(() => Effect.logWarning("Application inventory refresh failed.")))
    yield* publish({ ...receipt, phase: failed ? "failed" : "complete", message })
    yield* fs.remove(inbox)
  })
  yield* publish()
  yield* keepTicking(
    Effect.gen(function*() {
      yield* wakeSleeping("state/applications/" + project, "/exchange/in", operatorHost(project, domain, true))
      if ((yield* Clock.currentTimeMillis) >= next || (yield* fs.exists(inbox))) return yield* withAgentSlot(tick)
      if ((yield* Clock.currentTimeMillis) - state.at > 20000) yield* publish()
    }),
    { spaced: "2 seconds" }
  )
})

const program = Effect.gen(function*() {
  const [command, first, second] = process.argv.slice(2)
  switch (command) {
    case "test-recovery": {
      yield* verifyRecoveredApp(yield* Config.NonEmptyString("PROJECT"), first, true)
      return yield* (yield* FileSystem.FileSystem).writeFileString("recovered", first)
    }
    case "invalidate-kit":
      return yield* invalidateKit
    case "setup":
    case "bootstrap":
      return yield* verifySetup(command === "bootstrap", first === "--reopen").pipe(
        Effect.catch(Effect.fnUntraced(function*(error) {
          if (isHostError(error)) yield* Console.error(error.message)
          // 16.8: Setup.ts still fails with strings until 16.7 converts it.
          else if (typeof error === "string") yield* Console.error(error)
          else {
            yield* Effect.logError("Setup check failed", error)
            yield* Console.error("Check project configuration and the running edge and server.")
          }
          process.exitCode = 1
        }))
      )
    case "check-platform":
      return yield* checkPlatform(first, second === "freeze")
    case undefined:
      return yield* initial
  }
  return yield* new HostUsage({ message: "Unknown host agent command." })
})

// The branches fail differently; one generator joins them into a single Effect type.
Effect.gen(function*() {
  return yield* program
}).pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]), NodeRuntime.runMain)
