/**
 * Keep install approval, rollback pointers and deployment credentials on the operator host.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import { Link, LinkRequest, ReviewedUse } from "@envoyos/protocol/Agent"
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
import { checkUnused, dropDatabase, provision, updateConnections } from "./AppDatabase.ts"
import { forgetVersion, previousVersion, retainVersion } from "./AppImages.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { beforeUpdate, rollbackUpdate } from "./AppPoints.ts"
import { readSigned } from "./AppRelease.ts"
import { route } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active, plan, recover, root, summary } from "./AppState.ts"
import { compatible } from "./Feed.ts"
import {
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  OperatorRefused,
  ReleaseRejected,
  ReviewChanged
} from "./HostError.ts"
import { managedLabel, proveApp } from "./RouteProof.ts"
import { write, writeText } from "./StateFile.ts"
import { removeStatic } from "./StaticApp.ts"

const stateFailure = (file: string) =>
  new HostStateInvalid({ message: "Cannot read or update " + file + " in the installation directory.", file })

const unexpected = () => new HostStateInvalid({ message: "Unexpected application operator response." })

// What Core's plan reports about uses of other apps. Only `links` and `confirm` are approved; the rest is shown.
const linkPlan = Schema.Struct({
  links: Schema.Array(Link),
  confirm: Schema.Array(Deployment.fields.id),
  uses: Schema.Array(ReviewedUse),
  requests: Schema.Array(LinkRequest),
  warnings: Schema.Array(Schema.String)
})

// Deployment files live in the installation directory, so every file failure is a state problem with its path.
const stateFiles = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  return {
    exists: (file: string) => fs.exists(file).pipe(Effect.mapError(() => stateFailure(file))),
    readFileString: (file: string) => fs.readFileString(file).pipe(Effect.mapError(() => stateFailure(file))),
    makeDirectory: (directory: string, options: { readonly recursive: boolean; readonly mode: number }) =>
      fs.makeDirectory(directory, options).pipe(Effect.mapError(() => stateFailure(directory))),
    remove: (file: string, options: { readonly recursive?: boolean; readonly force?: boolean }) =>
      fs.remove(file, options).pipe(Effect.mapError(() => stateFailure(file))),
    rename: (from: string, to: string) => fs.rename(from, to).pipe(Effect.mapError(() => stateFailure(to)))
  }
})

/**
 * Review, stage and activate an application release on this host.
 * @internal
 */
export const deployApplication = Effect.fn("Applications.deploy")(function*(host: OperatorHost, input: {
  onPlan?: (value: typeof plan.Type, approval: string, links: typeof linkPlan.Type) => void
  environment?: string
  reinstall?: boolean
  file: string
  origin: string
  grant: string
  /** The uses of other apps the owner chose and the pending requests to this app the owner confirms. */
  links?: ReadonlyArray<Link>
  confirm?: ReadonlyArray<string>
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
  const fs = yield* stateFiles
  const { release, signed, publisher, digest } = yield* readSigned(input.file)
  if (!compatible(release)) {
    return yield* new ReleaseRejected({
      message: "Incompatible EnvoyOS version. Check the app platform requirements.",
      reason: "Version"
    })
  }
  const slug = release.manifest.id
  const webOnly = release.manifest.profile === "static"
  if (webOnly && (!host.managed || input.manual || input.port !== undefined)) {
    return yield* new HostUsage({
      message: "Install static tools through the managed edge without a port or manual server."
    })
  }
  const plans = root(host) + "/plans"
  if (input.plan) {
    if (input.apply || input.finish || input.abort) {
      return yield* new HostUsage({ message: "Review a plan before applying it." })
    }
    const origin = input.origin || "https://" + slug + "." + host.domain
    if (host.managed && !managedLabel(host.domain, origin)) {
      return yield* new HostUsage({ message: "Choose an unused app subdomain." })
    }
    if (host.managed) {
      const installed = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(
        yield* host.request({ action: "list" })
      ).pipe(Effect.mapError(unexpected))
      const other = installed.find((row) => row.origin === origin && row.slug !== slug)
      if (other) {
        return yield* new HostUsage({ message: origin + " belongs to " + other.slug + ". Choose another hostname." })
      }
    }
    const grants = [...release.manifest.capabilities.required, ...input.grant.split(",").filter(Boolean)]
    const result = yield* host.request({
      action: "plan",
      signed,
      origin,
      grants,
      ...input.links && { links: input.links },
      ...input.confirm && { confirm: input.confirm }
    }).pipe(
      // Name the app and address; a timeout or a stopped server passes through with its own message.
      Effect.catchTag("OperatorRefused", (refused) =>
        Effect.fail(
          new OperatorRefused({ ...refused, message: "Cannot plan " + slug + " at " + origin + ". " + refused.message })
        ))
    )
    const { hash, id, revision, ...links } = yield* Schema.decodeUnknownEffect(
      Schema.Struct({ hash: fingerprint, id: Deployment.fields.id, revision: Schema.Int, ...linkPlan.fields })
    )(result).pipe(Effect.mapError(unexpected))
    const previous = yield* active(root(host) + "/" + id)
    if (revision > 0 && !previous && !(yield* fs.exists(root(host) + "/" + id + "/postgres"))) {
      return yield* new HostStateInvalid({ message: "This app belongs to another deployment manager." })
    }
    if (!input.onPlan && Boolean(previous) !== input.update) {
      return yield* new HostUsage({
        message: "Use update for an existing deployment, install for a new one. Check your operator directory."
      })
    }
    if (previous && (previous.app.id !== id || previous.app.project !== host.project || previous.app.slug !== slug)) {
      return yield* new HostStateInvalid({ message: "The recorded deployment belongs to another application." })
    }
    if (previous && (previous.app.manual !== input.manual || Boolean(previous.app.managed) !== host.managed)) {
      return yield* new HostUsage({ message: "Keep the current database and deployment mode on update." })
    }

    if (previous && Boolean(previous.app.static) !== webOnly) {
      return yield* new HostPrecondition({
        message: "Remove the existing app before switching between static and server profiles.",
        next: "Remove the existing application."
      })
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
      links: links.links,
      confirm: links.confirm,
      publisher
    }).pipe(Effect.mapError(() => new HostUsage({ message: "Choose a loopback port from 1024 to 65535." })))
    const approval = sha256Hex(JSON.stringify(reviewed))
    yield* fs.makeDirectory(plans, { recursive: true, mode: 0o700 })
    yield* write(plans + "/" + approval, reviewed)
    if (input.onPlan) return input.onPlan(reviewed, approval, links)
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
    return yield* new HostUsage({
      message: "Use --plan first, then --apply <approval> --publisher <verified fingerprint>."
    })
  }
  const approved = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(plan))(
    yield* fs.readFileString(plans + "/" + input.apply)
  ).pipe(Effect.mapError(() => stateFailure(plans + "/" + input.apply)))
  const { deployment: app, grants, links, confirm, hash } = approved
  if (
    sha256Hex(JSON.stringify(approved)) !== input.apply || approved.digest !== digest ||
    approved.publisher !== publisher ||
    app.project !== host.project || app.issuer !== host.issuer || approved.project !== host.project ||
    Boolean(app.static) !== webOnly || Boolean(app.managed) !== host.managed || slug !== app.slug ||
    app.image !== release.image
  ) {
    return yield* new ReviewChanged({ message: "Release or target changed. Review a new plan." })
  }
  const { id, origin } = app
  const path = root(host) + "/" + id
  if (!input.abort && !webOnly) {
    const limits = yield* admitPool(path, release.manifest.database)
    if (
      limits.connections !== approved.connections || limits.cpu !== approved.cpu ||
      limits.memoryMiB !== approved.memoryMiB
    ) {
      return yield* new ReviewChanged({ message: "Resource limits changed. Review a new plan." })
    }
  }
  const dir = path + "/" + input.apply
  if ((yield* fs.exists(path + "/candidate")) && (yield* fs.readFileString(path + "/candidate")) === input.apply) {
    const result = yield* host.request({ action: "doctor", slug })
    const row = yield* Schema.decodeUnknownEffect(summary)(result).pipe(Effect.mapError(unexpected))
    if (yield* recover(host, row)) return yield* Console.log(JSON.stringify(result, null, 2))
  }
  const previous = yield* active(path)
  if (host.managed && previous?.dir === dir) return
  if (input.update !== Boolean(previous)) {
    return yield* new ReviewChanged({ message: "The installation state changed. Review a new plan." })
  }
  if (host.managed && !input.abort) yield* proveApp(host, origin)
  yield* fs.makeDirectory(dir, { recursive: true, mode: 0o700 })
  const enrolled = yield* fs.exists(dir + (webOnly ? "/token" : "/credential"))
  if ((input.finish || input.abort) && !(yield* fs.exists(dir + "/token"))) {
    return yield* new HostPrecondition({ message: "Apply this plan first.", next: "Run the plan with --apply." })
  }
  // A crash between redemption and durable storage needs a new one-use token.
  const token = enrolled ? yield* fs.readFileString(dir + "/token") : opaqueToken()
  if (!enrolled) yield* writeText(dir + "/token", token)
  const reserved = dir + "/reserved"
  if (!previous && !webOnly && !app.manual && !(yield* fs.exists(reserved))) {
    yield* checkUnused(yield* host.postgres, id)
    yield* writeText(reserved, id)
  }
  if (previous && app.managed && !(yield* fs.exists(dir + "/rollback.json"))) {
    yield* retainVersion(dir, previous, digest)
  }
  const pending = yield* host.request({
    action: "apply",
    id,
    origin,
    signed,
    grants,
    links,
    confirm,
    hash,
    publisher,
    credential: token
  })
  const { operation, step } = yield* Schema.decodeUnknownEffect(
    Schema.Struct({ operation: Deployment.fields.id, step: Schema.Int })
  )(pending).pipe(Effect.mapError(unexpected))
  const progress = (step: number) => host.request({ action: "progress", operation, step })
  const aborting = dir + "/aborting"
  const rollback = Effect.gen(function*() {
    yield* writeText(aborting, operation)
    if (app.static) {
      yield* route(host, app, false)
      if (previous && !input.reinstall) yield* start(host, previous.dir, previous.app)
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
        if (!input.reinstall) {
          yield* start(host, previous.dir, previous.app)
        }
      } else {
        const postgres = yield* host.postgres
        yield* detach(postgres, app)
        if (approved.revision === 0 && (yield* fs.readFileString(reserved)) === id) {
          yield* dropDatabase(postgres, id)
        }
      }
    }
    if (app.managed && previous) {
      yield* forgetVersion(dir, app, (yield* previousVersion(previous.dir, previous.app))?.digest)
    }
    yield* host.request({ action: "fail", operation })
    yield* fs.remove(path + "/candidate", { force: true })
    yield* fs.remove(path + "/pending", { force: true })
    yield* fs.remove(previous ? dir : path, { recursive: true })
  })
  if (input.abort || (yield* fs.exists(aborting))) {
    yield* rollback
    if (!input.abort) {
      return yield* new ReviewChanged({ message: "The interrupted deployment was rolled back. Review a new plan." })
    }
    return yield* Console.log("Deployment canceled. Existing data retained.")
  }
  yield* Effect.gen(function*() {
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
      yield* start(host, dir, app, undefined, true)
      yield* progress(2)
    } else if (step < 2) {
      if (!enrolled) {
        const result = yield* host.request({ action: "enroll", id, token })
        const { credential } = yield* Schema.decodeUnknownEffect(Schema.Struct({ credential: Schema.String }))(
          result
        ).pipe(Effect.mapError(unexpected))
        yield* writeText(dir + "/credential", credential)
      }
      yield* write(dir + "/release.json", signed)
      if (host.managed && !(yield* fs.exists(dir + "/settings.env"))) {
        yield* writeText(dir + "/settings.env", input.environment ?? "")
      }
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
          yield* beforeUpdate(host, previous.app, operation)
        }
        yield* migrate(postgres, dir, app, yield* fs.readFileString(path + "/migrator"))
        yield* start(host, dir, app, undefined, true)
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
    yield* checkOrigin(app)
    if (step < 3) yield* progress(3)
    yield* writeText(path + "/candidate", input.apply)
  }).pipe(
    // A failed rollback is logged, so the error that caused it is the one the owner sees.
    Effect.tapError(() =>
      app.manual ? Effect.void : rollback.pipe(Effect.catchCause((cause) => Effect.logError("Rollback failed", cause)))
    )
  )

  if (app.manual && (!input.finish || step < 2)) return
  // Never undo an activation on a lost response. The candidate pointer lets Core settle it on replay.
  const result = yield* host.request({ action: "activate", operation })
  yield* fs.remove(path + "/pending", { force: true })
  yield* fs.rename(path + "/candidate", path + "/active")
  if (host.managed) {
    yield* route(host, app, true)
    if (previous) yield* forgetVersion(previous.dir, app, (yield* previousVersion(dir, app))?.digest)
  }
  if (webOnly && previous && (previous.app.image !== app.image || previous.app.version !== app.version)) {
    yield* removeStatic(yield* host.edge, previous.app)
  }
  yield* Console.log(JSON.stringify(result, null, 2))
})
