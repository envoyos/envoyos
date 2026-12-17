/**
 * Apply only plans owned by this agent and settings declared by the verified publisher.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, DeploymentRequest, Managed, Review } from "@envoyos/protocol/Agent"
import { Clock, Effect, FileSystem, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { attach, checkOrigin, runCompose } from "./AppCompose.ts"
import { deployApplication, manageApplication } from "./AppLifecycle.ts"
import { databaseName, docker, type OperatorHost, updateConnections } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { container, route } from "./AppRoutes.ts"
import { environment, saved, settingsFor, tidePublisher } from "./AppSettings.ts"
import { start } from "./AppStartup.ts"
import { active, recover, summary } from "./AppState.ts"
import { budgetSql } from "./ConnectionBudget.ts"
import { capacityCheck, restartStopped } from "./DiagnosticsHost.ts"
import { extendCertificates } from "./DomainProxy.ts"
import { latest } from "./Feed.ts"
import { writeText } from "./Installation.ts"

type Command = typeof DeploymentRequest.Type
const directory = (host: OperatorHost, id: string) => "state/applications/" + host.project + "/" + id
const defaults = {
  origin: "",
  grant: "",
  manual: false,
  port: undefined,
  publisher: "",
  plan: false,
  apply: "",
  finish: false,
  abort: false,
  update: false
}

/** @internal */
export const catalog = Effect.gen(function*() {
  const { release, publisher } = yield* readSigned("/opt/tide.json")
  const { id: slug, name, description, version } = release.manifest
  if (slug !== "tide" || publisher !== tidePublisher) return yield* Effect.fail("Untrusted catalog.")
  return [{ slug, name, description, version, publisher, refresh: !release.manifest.database }]
})

const review = Effect.fnUntraced(function*(host: OperatorHost, request: Extract<Command, { action: "review" }>) {
  const fs = yield* FileSystem.FileSystem
  const file = "review.json"
  if (request.source === "tide") {
    const [item] = yield* catalog
    if (!item.refresh) yield* fs.copyFile("/opt/tide.json", file)
    else {
      const next = yield* latest("envoyos/tide", "tide", tidePublisher, item.version, "manual").pipe(
        Effect.mapError(() =>
          "Could not verify a newer Tide release. Import a signed release.json with a database profile."
        )
      )
      if (!next?.release.manifest.database) {
        return yield* Effect.fail(
          "The bundled Tide version lacks database requirements. Import a newer signed release.json."
        )
      }
      yield* writeText(file, next.source)
    }
  } else if (/^review:[a-f0-9]{64}$/.test(request.source)) {
    yield* fs.copyFile(request.source.slice(7) + ".json", file)
  } else if (/^update:[a-f0-9]{64}$/.test(request.source)) {
    yield* fs.copyFile("updates/" + request.source.slice(7) + ".json", file)
  } else yield* writeText(file, request.source)
  const { release, publisher, digest } = yield* readSigned(file)
  const { id: slug, name, version, description, capabilities } = release.manifest
  const fields = settingsFor(release, publisher)
  if (request.grants.some((grant) => !capabilities.optional.includes(grant))) {
    return yield* Effect.fail("Choose declared optional grants only.")
  }
  const origin = "https://" + (request.label || slug) + "." + host.domain
  const expires = (yield* Clock.currentTimeMillis) + 600000
  let result: typeof Review.Type | undefined
  yield* deployApplication(host, {
    ...defaults,
    file,
    plan: true,
    grant: request.grants.join(","),
    origin,
    onPlan: (plan, approval) => {
      result = {
        id: plan.deployment.id,
        connections: plan.connections,
        digest,
        cpu: plan.cpu,
        memoryMiB: plan.memoryMiB,
        ...release.manifest.outbound ? { outbound: release.manifest.outbound } : {},
        minimumPool: release.manifest.database?.minimum ?? 0,
        recommendedPool: release.manifest.database?.recommended ?? 0,
        resources: (release.manifest.resources ?? []).map((resource) => resource.label),
        reinstall: false,
        slug,
        name,
        version,
        description,
        fields,
        origin,
        approval,
        publisher,
        expires,
        revision: plan.revision,
        update: false,
        official: slug === "tide" && publisher === tidePublisher,
        image: release.image,
        ...capabilities,
        grants: plan.grants,
        previous: []
      }
    }
  })
  if (!result) return yield* Effect.fail("Could not prepare the deployment.")
  const previous = yield* active(directory(host, result.id))
  const row = result.revision > 0
    ? yield* Schema.decodeUnknownEffect(Schema.Struct({ grants: Schema.Array(Schema.String), status: Schema.String }))(
      yield* host.request({ action: "doctor", slug })
    )
    : undefined
  if (previous && previous.app.origin !== origin) {
    return yield* Effect.fail("Keep the existing origin during an update.")
  }
  yield* fs.copyFile(file, result.approval + ".json")
  return {
    ...result,
    update: !!previous,
    previous: row?.grants ?? [],
    reinstall: row?.status === "removed",
    ...previous?.app.outbound ? { previousOutbound: previous.app.outbound } : {}
  }
})

const dump = Effect.fnUntraced(function*(host: OperatorHost, id: string) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const file = "/exchange/out/" + id + ".dump"
  const child = yield* spawner.spawn(
    ChildProcess.make("docker", [
      "exec",
      yield* host.postgres,
      "pg_dump",
      "-U",
      "postgres",
      "-Fc",
      "--no-owner",
      "--no-acl",
      "-d",
      databaseName(id)
    ], { stderr: "ignore" })
  )
  yield* Stream.run(child.stdout, fs.sink(file + ".tmp"))
  if ((yield* child.exitCode) !== 0) return yield* Effect.fail("The database export failed.")
  yield* fs.chmod(file + ".tmp", 0o644)
  yield* fs.rename(file + ".tmp", file)
}, Effect.scoped)

const manage = Effect.fnUntraced(function*(host: OperatorHost, request: Extract<Command, { slug: string }>) {
  const fs = yield* FileSystem.FileSystem
  const { slug, id, revision, action } = request
  const path = directory(host, id)
  const current = yield* active(path)
  if (
    !current?.app.managed || current.app.project !== host.project || current.app.slug !== slug || current.app.id !== id
  ) {
    return yield* Effect.fail("This application is not managed here.")
  }
  const { app, dir } = current
  const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug }))
  if (row.id !== id || row.revision !== revision || row.pending) {
    return yield* Effect.fail("Application changed. Refresh and try again.")
  }
  if (row.status === "active") {
    const signed = yield* readSigned(dir + "/release.json")
    if (
      Boolean(app.static) !== (signed.release.manifest.profile === "static") || row.digest !== signed.digest ||
      row.image !== signed.release.image || app.image !== row.image ||
      app.origin !== row.origin
    ) return yield* Effect.fail("Restore the matching kit.")
  }
  const stopped = path + "/stopped"
  if (action === "purge") {
    if (request.confirm !== slug || row.status !== "removed" || row.cleanupPending) {
      return yield* Effect.fail("Remove the app, wait for search cleanup and type the exact name.")
    }
    yield* fs.remove("/exchange/out/" + id + ".dump", { force: true })
    return yield* manageApplication(host, "purge", slug, null, id, revision)
  }
  if (app.static && (action === "export" || action === "configure")) {
    return yield* Effect.fail("Static tools have no server data or settings.")
  }
  if (action === "export") return yield* dump(host, id)
  if (action === "remove" || action === "disable" || action === "enable") {
    const expected = action === "disable" ? "active" : "disabled"
    if (row.status !== expected) return yield* Effect.fail("Refresh the app and check its current state.")
    yield* manageApplication(host, action, slug, null, "", revision)
    yield* fs.remove(stopped, { force: true })
    return
  }
  if (row.status !== "active") return yield* Effect.fail("Enable this application first.")
  if (action === "stop") {
    yield* writeText(stopped, "stopped")
    yield* route(host, app, false)
    if (!app.static) yield* runCompose(dir, app, "stop")
    yield* host.request({ action: "health", slug, revision, healthy: false })
    return
  }
  if (action === "configure") {
    const { release, publisher } = yield* readSigned(dir + "/release.json")
    const file = dir + "/settings.env"
    const backup = dir + "/settings.previous"
    const prior = yield* fs.readFileString((yield* fs.exists(backup)) ? backup : file)
    const next = yield* environment(settingsFor(release, publisher), yield* saved(dir), request.settings)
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
      yield* docker(["pull", app.image])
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
        return yield* Effect.fail("This review has changed. Refresh first.")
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
    ) return yield* Effect.fail("Approval expired or changed. Review again.")
    const fs = yield* FileSystem.FileSystem
    const file = plan.approval + ".json"
    const signed = yield* readSigned(file)
    if (signed.digest !== plan.digest || signed.publisher !== plan.publisher || signed.release.image !== plan.image) {
      return yield* Effect.fail("The reviewed release changed. Review again.")
    }
    const path = directory(host, plan.id)
    // A retry may own the last slots already. Recheck the live role before pulling the image.
    if (plan.connections) yield* updateConnections(yield* host.postgres, plan.id, plan.connections, true)

    const current = yield* active(path)
    const values = yield* environment(plan.fields, yield* saved(current?.dir), request.settings)
    if (plan.connections) yield* capacityCheck(host, plan.id)
    yield* docker(["pull", plan.image]).pipe(Effect.mapError(() => "Image download failed. Verify registry access."))
    if (!plan.update && state.domainChange) yield* extendCertificates(host, [...state.managed, plan])
    yield* deployApplication(host, {
      ...defaults,
      file,
      apply: plan.approval,
      publisher: plan.publisher,
      update: plan.update,
      environment: values
    })
    yield* fs.remove(path + "/stopped", { force: true })
    return null
  }
)

/** @internal */
export const inspectManaged = Effect.fnUntraced(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const postgres = yield* host.postgres
  const sql = (query: string) =>
    docker(["exec", postgres, "psql", "-XwAt", "-U", "postgres", "-d", "postgres", "-c", query])
  const slots = yield* sql(`SELECT available FROM (${budgetSql}) AS capacity`)
  const inspectionErrors: Array<string> = []
  const managed: Array<typeof Managed.Type> = []
  const rows = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(yield* host.request({ action: "list" }))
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
        return yield* Effect.fail("Release mismatch. Restore the matching kit.")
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
      let running = !app.static && (yield* Effect.isSuccess(container(app)))
      const stopped = yield* fs.exists(path + "/stopped")
      if (app.static) {
        if (!row.pending) {
          running = row.status === "active" && !stopped
          yield* route(host, app, running)
        }
      } else if (!row.pending && row.status === "active" && !stopped) {
        yield* attach(postgres, app)
        if (!running) running = yield* restartStopped(host, dir, app)
      } else if (!row.pending && running && (row.status === "disabled" || row.status === "removed" || stopped)) {
        yield* route(host, app, false)
        yield* runCompose(dir, app, row.status === "removed" ? "down" : "stop")
        running = false
      }
      let cpu = ""
      let memory = ""
      if (!app.static && running && row.status === "active" && !row.pending && !stopped) {
        yield* route(host, app, true)
        const stats = yield* docker([
          "stats",
          "--no-stream",
          "--format",
          "{{.CPUPerc}}|{{.MemUsage}}",
          yield* container(app)
        ])
        ;[cpu, memory] = stats.split("|")
      }
      let healthy = false
      if (!row.pending && row.status === "active") {
        healthy = running && !stopped && (yield* Effect.isSuccess(checkOrigin(app)))
        if (healthy !== row.healthy) {
          yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy })
        }
      }
      const databaseBytes = app.static
        ? 0
        : Number(yield* sql("SELECT pg_database_size('" + databaseName(row.id) + "')"))
      managed.push({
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
        fields: settingsFor(release, publisher),
        configured: Object.keys(yield* saved(dir)),
        cpu,
        memory,
        databaseBytes
      })
    }).pipe(Effect.catch(() => {
      inspectionErrors.push(
        row.slug + " · Could not verify the managed app. Check its signed release, recovery kit and database."
      )
      return Effect.logWarning("Could not inspect application " + row.slug)
    }))
  }
  return { managed, inspectionErrors, capacity: Math.max(0, Number(slots)) }
})
