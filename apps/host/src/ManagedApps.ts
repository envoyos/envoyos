/**
 * Apply only plans owned by this agent and settings declared by the verified publisher.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, DeploymentRequest, Managed } from "@envoyos/protocol/Agent"
import { sleeps } from "@envoyos/sdk/Application"
import { Clock, Effect, FileSystem, Option, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { attach, checkOrigin, runCompose } from "./AppCompose.ts"
import { databaseName, updateConnections } from "./AppDatabase.ts"
import { restartStopped } from "./AppDiagnostics.ts"
import { fetchImage, previousVersion } from "./AppImages.ts"
import { deployApplication } from "./AppLifecycle.ts"
import { manageApplication } from "./AppManagement.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { defaults, review } from "./AppReview.ts"
import { container, route } from "./AppRoutes.ts"
import { environment, saved } from "./AppSettings.ts"
import { settle } from "./AppSleep.ts"
import { start } from "./AppStartup.ts"
import { active, recover, summary } from "./AppState.ts"
import { budgetSql } from "./ConnectionBudget.ts"
import { capacityCheck, type Usage } from "./DiagnosticsHost.ts"
import { docker, psql, redact } from "./Docker.ts"
import { extendCertificates } from "./DomainProxy.ts"
import {
  DockerFailed,
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  ReleaseRejected,
  ReviewChanged
} from "./HostError.ts"
import { write, writeText } from "./Installation.ts"
import { directory } from "./PointRecords.ts"

type Command = typeof DeploymentRequest.Type

const stateFailure = (file: string) =>
  new HostStateInvalid({ message: "Cannot read or update " + file + " in the installation directory.", file })

const unexpected = () => new HostStateInvalid({ message: "Unexpected application operator response." })

// Markers, settings and exports live in the installation directory, so a file failure is a state problem.
const stateFiles = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  return {
    exists: (file: string) => fs.exists(file).pipe(Effect.mapError(() => stateFailure(file))),
    readFileString: (file: string) => fs.readFileString(file).pipe(Effect.mapError(() => stateFailure(file))),
    stat: (file: string) => fs.stat(file).pipe(Effect.mapError(() => stateFailure(file))),
    remove: (file: string, options?: { readonly force?: boolean }) =>
      fs.remove(file, options).pipe(Effect.mapError(() => stateFailure(file)))
  }
})

const listed = (host: OperatorHost) =>
  Effect.flatMap(
    host.request({ action: "list" }),
    (rows) => Schema.decodeUnknownEffect(Schema.Array(summary))(rows).pipe(Effect.mapError(unexpected))
  )
const dump = Effect.fnUntraced(function*(host: OperatorHost, id: string) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const file = "/exchange/out/" + id + ".dump"
  const command = "exec pg_dump"
  const postgres = yield* host.postgres
  const child = yield* spawner.spawn(
    ChildProcess.make("docker", [
      "exec",
      postgres,
      "pg_dump",
      "-U",
      "postgres",
      "-Fc",
      "--no-owner",
      "--no-acl",
      "-d",
      databaseName(id)
    ], { stdout: "pipe", stderr: "pipe", forceKillAfter: "5 seconds" })
  ).pipe(Effect.mapError(() => new DockerFailed({ message: "Docker is not available.", command, reason: "Spawn" })))

  // Stream the dump to disk while draining stderr, so neither pipe can block pg_dump.
  const [, diagnostic, exitCode] = yield* Effect.all([
    Stream.run(child.stdout, fs.sink(file + ".tmp")).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot write the database export.", file }))
    ),
    child.stderr.pipe(Stream.decodeText(), Stream.mkString, Effect.orElseSucceed(() => "")),
    child.exitCode.pipe(
      Effect.mapError(() =>
        new DockerFailed({ message: "Docker " + command + " stopped unexpectedly.", command, reason: "Spawn" })
      )
    )
  ], { concurrency: 3 }).pipe(
    Effect.timeoutOrElse({
      duration: "30 minutes",
      orElse: () =>
        Effect.fail(new DockerFailed({ message: "The database export timed out.", command, reason: "Timeout" }))
    })
  )

  if (exitCode !== 0) {
    yield* Effect.logDebug("Docker failed", { command, exitCode, stderr: redact(diagnostic.slice(0, 4096)) })

    return yield* new DockerFailed({ message: "The database export failed.", command, reason: "Exit", exitCode })
  }

  yield* fs.chmod(file + ".tmp", 0o644).pipe(
    Effect.andThen(fs.rename(file + ".tmp", file)),
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot publish the database export.", file }))
  )
}, Effect.scoped)

const manage = Effect.fnUntraced(function*(host: OperatorHost, request: Extract<Command, { slug: string }>) {
  const fs = yield* stateFiles
  const { slug, id, revision, action } = request
  const path = directory(host, id)
  const current = yield* active(path)
  if (
    !current?.app.managed || current.app.project !== host.project || current.app.slug !== slug || current.app.id !== id
  ) {
    return yield* new HostUsage({ message: "This application is not managed here." })
  }
  const { app, dir } = current
  const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug })).pipe(
    Effect.mapError(unexpected)
  )
  if (row.id !== id || row.revision !== revision || row.pending) {
    return yield* new ReviewChanged({ message: "Application changed. Refresh and try again." })
  }
  if (row.status === "active") {
    const signed = yield* readSigned(dir + "/release.json")
    if (
      Boolean(app.static) !== (signed.release.manifest.profile === "static") || row.digest !== signed.digest ||
      row.image !== signed.release.image || app.image !== row.image ||
      app.origin !== row.origin
    ) {
      return yield* new ReleaseRejected({
        message: "The installed release does not match this host. Restore the matching kit.",
        reason: "Mismatch"
      })
    }
  }
  const stopped = path + "/stopped"
  if (action === "purge") {
    if (request.confirm !== slug || row.status !== "removed" || row.cleanupPending) {
      return yield* new HostUsage({ message: "Remove the app, wait for search cleanup and type the exact name." })
    }
    yield* fs.remove("/exchange/out/" + id + ".dump", { force: true })
    return yield* manageApplication(host, "purge", slug, null, id, revision)
  }
  if (app.static && (action === "export" || action === "configure")) {
    return yield* new HostUsage({ message: "Static tools have no server data or settings." })
  }
  if (action === "export") return yield* dump(host, id)
  if (action === "remove" || action === "disable" || action === "enable") {
    const expected = action === "disable" ? "active" : "disabled"
    if (row.status !== expected) {
      return yield* new ReviewChanged({ message: "Refresh the app and check its current state." })
    }
    yield* manageApplication(host, action, slug, null, "", revision)
    yield* fs.remove(stopped, { force: true })
    return
  }
  if (row.status !== "active") {
    return yield* new HostPrecondition({ message: "Enable this application first.", next: "Enable the application." })
  }
  if (action === "stop") {
    yield* writeText(stopped, "stopped")
    yield* route(host, app, false)
    if (!app.static) yield* runCompose(dir, app, "stop")
    yield* host.request({ action: "health", slug, revision, healthy: false })
    return
  }
  if (action !== "start" && (yield* fs.exists(stopped))) {
    return yield* new HostPrecondition({
      message: "Start the paused application first.",
      next: "Start the application."
    })
  }
  if (action === "configure") {
    const { release } = yield* readSigned(dir + "/release.json")
    const file = dir + "/settings.env"
    const backup = dir + "/settings.previous"
    const prior = yield* fs.readFileString((yield* fs.exists(backup)) ? backup : file)
    const next = yield* environment(release.manifest.settings ?? [], yield* saved(dir), request.settings)
    if (!(yield* fs.exists(backup))) yield* writeText(backup, prior)
    yield* writeText(file, next)
    yield* start(host, dir, app, undefined, true).pipe(
      Effect.andThen(checkOrigin(app)),
      Effect.andThen(route(host, app, true)),
      Effect.tapError(() => Effect.gen(function*() {
        yield* writeText(file, prior)
        yield* start(host, dir, app)
        yield* checkOrigin(app)
        yield* fs.remove(backup)
      }))
    )
    yield* fs.remove(backup)
  } else {
    if (action === "repair") {
      yield* fs.remove(path + "/restarts.json", { force: true })
      yield* docker(["pull", app.image], { timeout: "10 minutes" })
    }
    yield* start(host, dir, app)
    yield* checkOrigin(app)
  }
  yield* fs.remove(stopped, { force: true })
  yield* host.request({ action: "health", slug, revision, healthy: true })
})

/** @internal */
export const perform = Effect.fn("Agent.perform")(
  function*(host: OperatorHost, request: Command, state: typeof Agent.Type, resume: boolean) {
    if (request.action === "decline") {
      if (state.review?.approval !== request.approval) {
        return yield* new ReviewChanged({ message: "This review has changed. Refresh first." })
      }
      return null
    }
    if (request.action === "review") return yield* review(host, request)
    if (request.action !== "apply") {
      yield* manage(host, request)
      return null
    }
    const plan = state.review
    if (
      !plan || plan.approval !== request.approval || plan.publisher !== request.publisher ||
      (!resume && plan.expires < (yield* Clock.currentTimeMillis))
    ) return yield* new ReviewChanged({ message: "Approval expired or changed. Review again." })
    const fs = yield* stateFiles
    const file = plan.approval + ".json"
    const signed = yield* readSigned(file)
    if (signed.digest !== plan.digest || signed.publisher !== plan.publisher || signed.release.image !== plan.image) {
      return yield* new ReviewChanged({ message: "The reviewed release changed. Review again." })
    }
    const path = directory(host, plan.id)
    // A retry may own the last slots already. Recheck the live role before pulling the image.
    if (plan.connections) yield* updateConnections(yield* host.postgres, plan.id, plan.connections, true)

    const current = yield* active(path)
    if (yield* fs.exists(path + "/stopped")) {
      return yield* new HostPrecondition({
        message: "Start the paused application first.",
        next: "Start the application."
      })
    }
    const values = yield* environment(
      signed.release.manifest.settings ?? [],
      yield* saved(current?.dir),
      request.settings
    )
    if (!resume) yield* capacityCheck(host, plan.id, plan.connections === 0)
    yield* fetchImage(plan.image)
    if (!plan.update && plan.route === "managed") {
      const rows = yield* listed(host)
      yield* extendCertificates(host, [...rows, plan])
    }
    yield* deployApplication(host, {
      ...defaults,
      file,
      apply: plan.approval,
      publisher: plan.publisher,
      update: plan.update,
      reinstall: plan.reinstall,
      environment: values
    })
    return null
  }
)

/** @internal */
export const inspectManaged = Effect.fnUntraced(function*(host: OperatorHost, usage: Usage) {
  const fs = yield* stateFiles
  const postgres = yield* host.postgres
  // The edge keeps routes in tmpfs. A restarted or replaced edge starts without them.
  const edge = yield* Effect.cached(
    Effect.flatMap(host.edge, (id) => docker(["inspect", "--format", "{{.Id}} {{.State.StartedAt}}", id]))
  )
  const sql = (query: string) => psql(postgres, "postgres", query + ";\n", { user: "postgres" })
  const slots = yield* sql(`SELECT available FROM (${budgetSql}) AS capacity`)
  const inspectionErrors: Array<string> = []
  const managed: Array<typeof Managed.Type> = []
  const rows = yield* listed(host)
  if (yield* fs.exists("recovered")) {
    // A kit can outlive its approvals. Resume each worker only after the owner checks its data and external services.
    for (const row of rows) {
      const path = directory(host, row.id)
      if (yield* fs.exists(path)) yield* writeText(path + "/stopped", "recovered")
    }
    yield* fs.remove("updates.json", { force: true })
    yield* fs.remove("updating.json", { force: true })
    yield* fs.remove("recovered")
  }
  for (const row of rows) {
    yield* Effect.gen(function*() {
      const path = directory(host, row.id)
      if (!row.pending) yield* recover(host, row)
      const current = yield* active(path)
      if (!current?.app.managed || current.app.project !== host.project || current.app.id !== row.id) return
      const { app, dir } = current
      const { release, publisher, digest } = yield* readSigned(dir + "/release.json")
      if (
        !row.pending && row.status === "active" &&
        (Boolean(app.static) !== (release.manifest.profile === "static") || row.digest !== digest ||
          row.image !== release.image || app.image !== release.image ||
          app.origin !== row.origin)
      ) {
        return yield* new ReleaseRejected({
          message: "Release mismatch. Restore the matching kit.",
          reason: "Mismatch"
        })
      }
      const file = "/exchange/out/" + row.id + ".dump"
      let exportUntil = 0
      if (yield* fs.exists(file)) {
        const info = yield* fs.stat(file)
        if (info.mtime._tag === "Some") exportUntil = info.mtime.value.getTime() + 900000
        if (exportUntil <= (yield* Clock.currentTimeMillis)) {
          yield* fs.remove(file)
          exportUntil = 0
        }
      }
      let id = app.static ? undefined : Option.getOrUndefined(yield* Effect.option(container(app)))
      let running = id !== undefined
      const stopped = yield* fs.exists(path + "/stopped")
      // Publish routes and networks only when what they depend on changed since the last publish.
      const marker = path + "/routed"
      const routed = Effect.fnUntraced(function*(...parts: Array<string>) {
        const state = [host.domain, yield* edge, ...parts].join(" ")
        const same = (yield* fs.exists(marker)) && (yield* fs.readFileString(marker)) === state
        return { same, save: writeText(marker, state) }
      })
      let cpu = ""
      let memory = ""
      let sleeping = false
      if (app.static) {
        if (!row.pending) {
          running = row.status === "active" && !stopped
          const state = yield* routed(String(running))
          if (!state.same) {
            yield* route(host, app, running)
            yield* state.save
          }
        }
      } else if (!row.pending && row.status === "active" && !stopped) {
        sleeping = yield* settle(path, dir, app, {
          eligible: sleeps(release.manifest) && exportUntil === 0,
          running,
          work: row.work ?? { busy: false, wakeAt: null }
        })
        if (sleeping) running = false
        else if (!running) {
          yield* attach(postgres, app)
          running = yield* restartStopped(host, dir, app)
          if (running) id = Option.getOrUndefined(yield* Effect.option(container(app)))
        }
        if (running && id !== undefined) {
          const state = yield* routed(postgres, id, String(row.revision))
          if (!state.same) {
            yield* attach(postgres, app)
            yield* route(host, app, true)
            yield* state.save
          }
          ;({ cpu, memory } = usage.get(id) ?? { cpu, memory })
        }
      } else if (!row.pending && running && (row.status === "disabled" || row.status === "removed" || stopped)) {
        yield* route(host, app, false)
        yield* fs.remove(marker, { force: true })
        yield* runCompose(dir, app, row.status === "removed" ? "down" : "stop")
        running = false
      }
      // A sleeping app keeps its routes and the health of its last wake.
      let healthy = sleeping && row.healthy
      if (!row.pending && row.status === "active" && !sleeping) {
        healthy = running && !stopped && (yield* Effect.isSuccess(checkOrigin(app)))
        if (healthy !== row.healthy) {
          yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy })
        }
      }
      const databaseBytes = app.static
        ? 0
        : Number(yield* sql("SELECT pg_database_size('" + databaseName(row.id) + "')"))
      const previous = yield* previousVersion(dir, app)
      let rollback
      if (previous && previous.publisher === publisher && previous.digest !== digest && row.status === "active") {
        const source = previous.digest + ".json"
        if (!(yield* fs.exists(source))) yield* write(source, previous.signed)
        const optional = previous.release.manifest.capabilities.optional
        rollback = {
          version: previous.release.version,
          digest: previous.digest,
          grants: row.grants?.filter((grant) => optional.includes(grant)) ?? []
        }
      }
      managed.push({
        paused: stopped,
        ...sleeping ? { sleeping } : {},
        ...rollback ? { rollback } : {},
        ...app.static ? { static: true as const } : {},
        id: row.id,
        slug: row.slug,
        revision: row.revision,
        healthy,
        running,
        status: row.status,
        version: row.version,
        origin: row.origin,
        exportUntil,
        fields: release.manifest.settings ?? [],
        configured: Object.keys(yield* saved(dir)),
        cpu,
        memory,
        databaseBytes
      })
    }).pipe(Effect.catch(() => {
      inspectionErrors.push(
        "Couldn’t verify " + row.slug + ". Check its signed release, recovery kit and database."
      )
      return Effect.logWarning("Could not inspect application " + row.slug)
    }))
  }
  return { managed, inspectionErrors, capacity: Math.max(0, Number(slots)) }
})
