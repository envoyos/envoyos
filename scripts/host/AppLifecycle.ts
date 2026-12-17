/**
 * Keep install approval, rollback pointers and deployment credentials on the operator host.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import { Console, Effect, FileSystem, Schema } from "effect"
import {
  admitPool,
  attach,
  checkOrigin,
  Deployment,
  detach,
  migrate,
  render,
  resourceLimits,
  runCompose
} from "./AppCompose.ts"
import { cleanupEmpty, dropDatabase, type OperatorHost, provision, updateConnections } from "./AppOperator.ts"
import { beforeUpdate, purgePoints, rollbackUpdate } from "./AppPoints.ts"
import { readSigned } from "./AppRelease.ts"
import { route } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active, plan, recover, root, summary } from "./AppState.ts"
import { compatible } from "./Feed.ts"
import { write, writeText } from "./Installation.ts"
import { managedLabel, proveApp } from "./RouteProof.ts"
import { removeStatic } from "./StaticApp.ts"

/** @internal */
export const deployApplication = Effect.fn("Applications.deploy")(function*(host: OperatorHost, input: {
  onPlan?: (value: typeof plan.Type, approval: string) => void
  environment?: string
  file: string
  origin: string
  grant: string
  manual: boolean
  /** Loopback port. Defaults to the previous deployment's port on update, otherwise 4201. */
  port: number | undefined
  publisher: string
  plan: boolean
  apply: string
  finish: boolean
  abort: boolean
  update: boolean
}) {
  const fs = yield* FileSystem.FileSystem
  const { release, signed, publisher, digest } = yield* readSigned(input.file)
  if (!compatible(release)) {
    return yield* Effect.fail("Incompatible EnvoyOS version. Check the app platform requirements.")
  }
  const slug = release.manifest.id
  const webOnly = release.manifest.profile === "static"
  if (webOnly && (!host.managed || input.manual || input.port !== undefined)) {
    return yield* Effect.fail("Install static tools through the managed edge without a port or manual server.")
  }
  const plans = root(host) + "/plans"
  if (input.plan) {
    if (input.apply || input.finish || input.abort) return yield* Effect.fail("Review a plan before applying it.")
    const origin = input.origin || "https://" + slug + "." + host.domain
    if (host.managed && !managedLabel(host.domain, origin)) return yield* Effect.fail("Choose an unused app subdomain.")
    if (host.managed) {
      const installed = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(
        yield* host.request({ action: "list" })
      )
      const other = installed.find((row) => row.origin === origin && row.slug !== slug)
      if (other) return yield* Effect.fail(origin + " belongs to " + other.slug + ". Choose another hostname.")
    }
    const grants = [...release.manifest.capabilities.required, ...input.grant.split(",").filter(Boolean)]
    const result = yield* host.request({ action: "plan", signed, origin, grants }).pipe(
      Effect.mapError(() => "Cannot reserve " + origin + ". Check duplicate hosts, publisher, schema and app status.")
    )
    const { hash, id, revision } = yield* Schema.decodeUnknownEffect(
      Schema.Struct({ hash: fingerprint, id: Deployment.fields.id, revision: Schema.Int })
    )(result)
    const previous = yield* active(root(host) + "/" + id)
    if (revision > 0 && !previous && !(yield* fs.exists(root(host) + "/" + id + "/postgres"))) {
      return yield* Effect.fail("This app belongs to another deployment manager.")
    }
    if (!input.onPlan && Boolean(previous) !== input.update) {
      return yield* Effect.fail(
        "Use update for an existing deployment, install for a new one. Check your operator directory."
      )
    }
    if (previous && (previous.app.manual !== input.manual || Boolean(previous.app.managed) !== host.managed)) {
      return yield* Effect.fail("Keep the current database and deployment mode on update.")
    }

    if (previous && Boolean(previous.app.static) !== webOnly) {
      return yield* Effect.fail("Remove the existing app before switching between static and server profiles.")
    }
    const limits = webOnly
      ? { connections: 0, cpu: 0, memoryMiB: 0 }
      : yield* admitPool(root(host) + "/" + id, release.manifest.database)
    if (!input.manual && !webOnly) yield* updateConnections(yield* host.postgres, id, limits.connections, true)
    const deployment = {
      ...webOnly ? { static: true } : {},
      ...release.manifest.outbound ? { outbound: release.manifest.outbound } : {},
      ...release.manifest.database ? { database: release.manifest.database } : {},
      id,
      project: host.project,
      slug,
      origin,
      version: release.version,
      image: release.image,
      issuer: host.issuer,
      manual: input.manual,
      ...host.managed ? { managed: true } : {},
      // Existing proxies still target the previous port.
      port: input.port ?? previous?.app.port ?? 4201
    }
    const reviewed = yield* Schema.decodeUnknownEffect(plan)({
      deployment,
      connections: limits.connections,
      cpu: limits.cpu,
      memoryMiB: limits.memoryMiB,
      project: host.project,
      revision,
      digest,
      hash,
      grants,
      publisher
    })
    const approval = sha256Hex(JSON.stringify(reviewed))
    yield* fs.makeDirectory(plans, { recursive: true, mode: 0o700 })
    yield* write(plans + "/" + approval, reviewed)
    if (input.onPlan) return input.onPlan(reviewed, approval)
    return yield* Console.log(
      JSON.stringify(
        {
          approval,
          proposal: result,
          previous: previous?.app,
          deployment,
          resources: webOnly ? { hosting: "Public static files on the managed edge" } : {
            connections: limits.connections,
            cpu: limits.cpu,
            memory: limits.memoryMiB + " MiB",
            processes: 128,
            database: input.manual
              ? "Operator supplied"
              : previous
              ? "Reuse existing database"
              : "Create dedicated PostgreSQL database and role"
          },
          routing: webOnly ? "Serve " + origin + " through the managed edge." : "Configure TLS for " + origin + " to " +
            (input.manual ? "app:4100" : "127.0.0.1:" + deployment.port) +
            " before activation."
        },
        null,
        2
      )
    )
  }
  if (!Schema.is(fingerprint)(input.apply) || publisher !== input.publisher || (input.finish && input.abort)) {
    return yield* Effect.fail("Use --plan first, then --apply <approval> --publisher <verified fingerprint>.")
  }
  const approved = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(plan))(
    yield* fs.readFileString(plans + "/" + input.apply)
  )
  const { deployment: app, grants, hash } = approved
  if (
    sha256Hex(JSON.stringify(approved)) !== input.apply || approved.digest !== digest ||
    approved.publisher !== publisher ||
    app.project !== host.project || app.issuer !== host.issuer || approved.project !== host.project ||
    Boolean(app.static) !== webOnly || Boolean(app.managed) !== host.managed || slug !== app.slug ||
    app.image !== release.image
  ) {
    return yield* Effect.fail("Release or target changed. Review a new plan.")
  }
  const { id, origin } = app
  const path = root(host) + "/" + id
  if (!input.abort && !webOnly) {
    const limits = yield* admitPool(path, release.manifest.database)
    if (
      limits.connections !== approved.connections || limits.cpu !== approved.cpu ||
      limits.memoryMiB !== approved.memoryMiB
    ) {
      return yield* Effect.fail("Resource limits changed. Review a new plan.")
    }
  }
  const dir = path + "/" + input.apply
  if ((yield* fs.exists(path + "/candidate")) && (yield* fs.readFileString(path + "/candidate")) === input.apply) {
    const result = yield* host.request({ action: "doctor", slug })
    const row = yield* Schema.decodeUnknownEffect(summary)(result)
    if (yield* recover(host, row)) return yield* Console.log(JSON.stringify(result, null, 2))
  }
  const previous = yield* active(path)
  if (host.managed && previous?.dir === dir) return
  if (input.update !== Boolean(previous)) {
    return yield* Effect.fail("The installation state changed. Review a new plan.")
  }
  if (host.managed && !input.abort) yield* proveApp(host, origin)
  yield* fs.makeDirectory(dir, { recursive: true, mode: 0o700 })
  const enrolled = yield* fs.exists(dir + (webOnly ? "/token" : "/credential"))
  if ((input.finish || input.abort) && !(yield* fs.exists(dir + "/token"))) {
    return yield* Effect.fail("Apply this plan first.")
  }
  // A crash between redemption and durable storage needs a new one-use token.
  const token = enrolled ? yield* fs.readFileString(dir + "/token") : opaqueToken()
  if (!enrolled) yield* writeText(dir + "/token", token)
  const pending = yield* host.request({
    action: "apply",
    id,
    origin,
    signed,
    grants,
    hash,
    publisher,
    credential: token
  })
  const { operation, step } = yield* Schema.decodeUnknownEffect(
    Schema.Struct({ operation: Deployment.fields.id, step: Schema.Int })
  )(pending)
  const progress = (step: number) => host.request({ action: "progress", operation, step })
  const rollback = Effect.gen(function*() {
    if (app.static) {
      yield* route(host, app, false)
      if (previous) yield* start(host, previous.dir, previous.app)
    } else if (!app.manual) {
      if (app.managed) yield* route(host, app, false)
      if (yield* fs.exists(dir + "/compose.json")) yield* runCompose(dir, app, "down")
      if (previous) yield* rollbackUpdate(host, previous.app, operation)
      if (previous) {
        yield* updateConnections(
          yield* host.postgres,
          id,
          (yield* resourceLimits(path, previous.app.database)).connections
        )
        yield* start(host, previous.dir, previous.app)
      } else {
        const postgres = yield* host.postgres
        yield* detach(postgres, app)
        yield* cleanupEmpty(postgres, id)
      }
    }
    yield* host.request({ action: "fail", operation })
    yield* fs.remove(path + "/candidate", { force: true })
    yield* fs.remove(path + "/pending", { force: true })
    yield* fs.remove(dir, { recursive: true })
  })
  if (input.abort) {
    yield* rollback
    return yield* Console.log("Deployment canceled. Existing data retained.")
  }
  if (step < 1) {
    if (!app.manual && !webOnly) {
      if (!(yield* fs.exists(path + "/postgres"))) yield* writeText(path + "/postgres", secretHex())
      if (!(yield* fs.exists(path + "/migrator"))) yield* writeText(path + "/migrator", secretHex())
      yield* provision(
        yield* host.postgres,
        id,
        yield* fs.readFileString(path + "/postgres"),
        yield* fs.readFileString(path + "/migrator"),
        approved.connections
      )
    }
    yield* progress(1)
  }
  if (step < 2 && webOnly) {
    yield* write(dir + "/deployment.json", app)
    yield* write(dir + "/release.json", signed)
    yield* writeText(path + "/pending", input.apply)
    yield* start(host, dir, app, undefined, true).pipe(Effect.tapError(() => rollback))
    yield* progress(2)
  } else if (step < 2) {
    if (!enrolled) {
      const result = yield* host.request({ action: "enroll", id, token })
      const { credential } = yield* Schema.decodeUnknownEffect(Schema.Struct({ credential: Schema.String }))(result)
      yield* writeText(dir + "/credential", credential)
    }
    yield* write(dir + "/release.json", signed)
    if (host.managed) yield* writeText(dir + "/settings.env", input.environment ?? "")
    yield* render(
      dir,
      app,
      yield* fs.readFileString(dir + "/credential"),
      app.manual ? "" : yield* fs.readFileString(path + "/postgres")
    )
    yield* writeText(path + "/pending", input.apply)
    if (!app.manual) {
      const postgres = yield* host.postgres
      yield* attach(postgres, app)
      if (previous) {
        yield* beforeUpdate(host, previous.app, operation).pipe(Effect.tapError(() => rollback))
      }
      yield* migrate(postgres, dir, app, yield* fs.readFileString(path + "/migrator")).pipe(
        Effect.andThen(start(host, dir, app, undefined, true)),
        Effect.tapError(() => rollback)
      )
    }
    yield* progress(2)
    if (app.manual) {
      return yield* Console.log(
        "Deploy " + dir +
          "/compose.json with the private app.env and a dedicated DATABASE_URL. Run node dist/server/Migrate.js with a separate migration login before startup. Configure TLS, then repeat with --finish."
      )
    }
  }
  if (app.manual && !input.finish) {
    return yield* Console.log("Finish the manual deployment in " + dir + " then repeat with --finish.")
  }
  yield* checkOrigin(app).pipe(Effect.tapError(() => app.manual ? Effect.void : rollback))
  if (step < 3) yield* progress(3)
  yield* writeText(path + "/candidate", input.apply)
  const result = yield* host.request({ action: "activate", operation })
  yield* fs.remove(path + "/pending", { force: true })
  yield* fs.rename(path + "/candidate", path + "/active")
  if (host.managed) yield* route(host, app, true)
  if (webOnly && previous && (previous.app.image !== app.image || previous.app.version !== app.version)) {
    yield* removeStatic(yield* host.edge, previous.app)
  }
  yield* Console.log(JSON.stringify(result, null, 2))
})

/** @internal */
export const manageApplication = Effect.fn("Applications.manage")(
  function*(
    host: OperatorHost,
    action: "doctor" | "disable" | "enable" | "remove" | "lock" | "purge",
    slug: string,
    name: string | null = null,
    confirm = "",
    expected?: number
  ) {
    const fs = yield* FileSystem.FileSystem
    const result = yield* host.request({ action: "doctor", slug })
    const row = yield* Schema.decodeUnknownEffect(summary)(result)
    const { id, status } = row
    if (expected !== undefined && row.revision !== expected) {
      return yield* Effect.fail("The installation changed. Refresh and review again.")
    }
    if (row.restoring && action !== "doctor") return yield* Effect.fail("Finish recovery first.")
    let revision = row.revision
    yield* recover(host, row)
    const path = root(host) + "/" + id
    const current = (yield* active(path)) ?? (yield* active(path, "pending"))
    if (action === "doctor") {
      yield* Console.log(JSON.stringify(result, null, 2))
      if (current && status === "active") yield* checkOrigin(current.app)
      return
    }
    if (!current && action !== "lock") return yield* Effect.fail("Use the manager that installed this app.")
    if (action === "remove" && status !== "disabled" && status !== "removed") {
      return yield* Effect.fail("Disable the application before removing it.")
    }
    if (current?.app.managed && (action === "remove" || action === "disable")) {
      yield* route(host, current.app, false)
    }
    if (action === "purge") {
      if (!id || id !== confirm || status !== "removed" || !(yield* fs.exists(path))) {
        return yield* Effect.fail(
          "Remove the installation first and pass --confirm <installation UUID> from its operator directory."
        )
      }
      if (row.cleanupPending) {
        return yield* Effect.fail("Search deletions are still pending. Check the external index and retry purge.")
      }
      if (current?.app.managed) yield* route(host, current.app, false)
      if (current && !current.app.manual && !current.app.static) yield* purgePoints(host, current.app)
      if (yield* fs.exists(path + "/postgres")) {
        if (current) yield* runCompose(current.dir, current.app, "down")
        const postgres = yield* host.postgres
        if (current) yield* detach(postgres, current.app)
        yield* dropDatabase(postgres, id)
      } else if (!current?.app.static) {
        yield* Console.log("Delete the external database and application in your own hosting environment.")
      }
    }
    if (action === "enable" && status !== "disabled") return yield* Effect.fail("Enable a disabled app only.")
    if (action === "enable" && current) {
      if (!current.app.manual) yield* start(host, current.dir, current.app)
      yield* checkOrigin(current.app).pipe(
        Effect.tapError(() =>
          current.app.static
            ? route(host, current.app, false)
            : current.app.manual
            ? Effect.void
            : Effect.asVoid(runCompose(current.dir, current.app, "stop"))
        )
      )
      if (!row.healthy) {
        const result = yield* host.request({ action: "health", slug, revision, healthy: true })
        revision = (yield* Schema.decodeUnknownEffect(summary)(result)).revision
      }
    }
    const changed = (action === "disable" && status === "disabled") || (action === "remove" && status === "removed")
      ? result
      : yield* host.request({ action, slug, revision, ...action === "lock" ? { name } : {} })
    if (action === "purge") yield* fs.remove(path, { recursive: true })
    if (current && !current.app.static && (action === "disable" || action === "remove")) {
      if (current.app.manual) {
        yield* Console.log("Access revoked. Stop the manual deployment in your hosting environment.")
      } else yield* runCompose(current.dir, current.app, action === "disable" ? "stop" : "down")
    }
    yield* Console.log(JSON.stringify(changed, null, 2))
  }
)
