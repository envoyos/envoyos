/**
 * Keep install approval, rollback pointers and deployment credentials on the operator host.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import { Console, Effect, FileSystem, Schema } from "effect"
import { attach, checkOrigin, Deployment, detach, migrate, render, runCompose } from "./AppCompose.ts"
import { cleanupEmpty, dropDatabase, type OperatorHost, provision } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { route } from "./AppRoutes.ts"
import { write, writeText } from "./Installation.ts"

const plan = Schema.Struct({
  deployment: Deployment,
  project: Schema.String,
  revision: Schema.Int,
  digest: fingerprint,
  hash: fingerprint,
  grants: Schema.Array(Schema.String),
  publisher: fingerprint
})

/** @internal */
export const summary = Schema.Struct({
  id: Deployment.fields.id,
  slug: Deployment.fields.slug,
  status: Schema.String,
  healthy: Schema.Boolean,
  pending: Schema.optionalKey(Schema.Boolean),
  cleanupPending: Schema.optionalKey(Schema.Boolean),
  digest: fingerprint,
  revision: Schema.Int,
  version: Schema.String,
  image: Schema.String,
  origin: Schema.String
})

const root = (host: OperatorHost) => "state/applications/" + host.project

/** @internal */
export const active = Effect.fnUntraced(function*(path: string, pointer = "active") {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(path + "/" + pointer))) return
  const digest = yield* Schema.decodeUnknownEffect(fingerprint)(yield* fs.readFileString(path + "/" + pointer))
  const dir = path + "/" + digest
  const app = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Deployment))(
    yield* fs.readFileString(dir + "/deployment.json")
  )
  return { app, dir }
})

// An interrupted final response may leave an already active revision under the candidate pointer.
const recover = Effect.fnUntraced(function*(host: OperatorHost, row: typeof summary.Type) {
  const fs = yield* FileSystem.FileSystem
  const path = root(host) + "/" + row.id
  if (!(yield* fs.exists(path + "/candidate"))) return false
  const hash = yield* Schema.decodeUnknownEffect(fingerprint)(yield* fs.readFileString(path + "/candidate"))
  const approved = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(plan))(
    yield* fs.readFileString(root(host) + "/plans/" + hash)
  )
  if (
    row.revision !== approved.revision + 1 || row.status !== "active" || row.digest !== approved.digest ||
    row.origin !== approved.deployment.origin
  ) return false
  yield* fs.rename(path + "/candidate", path + "/active")
  return true
})

/** @internal */
export const start = Effect.fnUntraced(function*(host: OperatorHost, dir: string, app: Deployment) {
  yield* attach(yield* host.postgres, app)
  yield* runCompose(dir, app, "up", "-d", "--wait", "--wait-timeout", "120")
  if (app.managed) yield* route(host, app, true)
})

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
  const slug = release.manifest.id
  const plans = root(host) + "/plans"
  if (input.plan) {
    if (input.apply || input.finish || input.abort) return yield* Effect.fail("Review a plan before applying it.")
    const origin = input.origin || "https://" + slug + "." + host.domain
    const grants = [...release.manifest.capabilities.required, ...input.grant.split(",").filter(Boolean)]
    const result = yield* host.request({ action: "plan", signed, origin, grants })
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
    if (previous && previous.app.manual !== input.manual) {
      return yield* Effect.fail("Keep the current database and deployment mode on update.")
    }

    // The owner's proxy already points at the previous port. Changing it requires an explicit flag.
    const deployment = {
      id,
      project: host.project,
      slug,
      origin,
      version: release.version,
      image: release.image,
      issuer: host.issuer,
      manual: input.manual,
      ...host.managed ? { managed: true } : {},
      port: input.port ?? previous?.app.port ?? 4201
    }
    const reviewed = yield* Schema.decodeUnknownEffect(plan)({
      deployment,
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
          resources: {
            cpu: 1,
            memory: "512 MiB",
            processes: 128,
            database: input.manual
              ? "Operator supplied"
              : previous
              ? "Reuse existing database"
              : "Create dedicated PostgreSQL database and role"
          },
          routing: "Configure TLS for " + origin + " to " +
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
    slug !== app.slug || app.image !== release.image
  ) {
    return yield* Effect.fail("Release or target changed. Review a new plan.")
  }
  const { id, origin } = app
  const path = root(host) + "/" + id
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
  yield* fs.makeDirectory(dir, { recursive: true, mode: 0o700 })
  const enrolled = yield* fs.exists(dir + "/credential")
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
    if (!app.manual) {
      if (app.managed) yield* route(host, app, false)
      if (yield* fs.exists(dir + "/compose.json")) yield* runCompose(dir, app, "down")
      if (previous) yield* start(host, previous.dir, previous.app)
      else {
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
    if (!app.manual) {
      if (!(yield* fs.exists(path + "/postgres"))) yield* writeText(path + "/postgres", secretHex())
      if (!(yield* fs.exists(path + "/migrator"))) yield* writeText(path + "/migrator", secretHex())
      yield* provision(
        yield* host.postgres,
        id,
        yield* fs.readFileString(path + "/postgres"),
        yield* fs.readFileString(path + "/migrator")
      )
    }
    yield* progress(1)
  }
  if (step < 2) {
    if (!enrolled) {
      const result = yield* host.request({ action: "enroll", id, token })
      const { credential } = yield* Schema.decodeUnknownEffect(Schema.Struct({ credential: Schema.String }))(result)
      yield* writeText(dir + "/credential", credential)
    }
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
      yield* migrate(postgres, dir, app, yield* fs.readFileString(path + "/migrator")).pipe(
        Effect.andThen(start(host, dir, app)),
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
  yield* fs.rename(path + "/candidate", path + "/active")
  yield* fs.remove(path + "/pending", { force: true })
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
    if (current?.app.managed && (action === "purge" || action === "remove" || action === "disable")) {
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
      if (yield* fs.exists(path + "/postgres")) {
        if (current) yield* runCompose(current.dir, current.app, "down")
        const postgres = yield* host.postgres
        if (current) yield* detach(postgres, current.app)
        yield* dropDatabase(postgres, id)
      } else yield* Console.log("Delete the external database and application in your own hosting environment.")
    }
    if (action === "enable" && status !== "disabled") return yield* Effect.fail("Enable a disabled app only.")
    if (action === "enable" && current) {
      if (!current.app.manual) yield* start(host, current.dir, current.app)
      yield* checkOrigin(current.app).pipe(
        Effect.tapError(() => current.app.manual ? Effect.void : runCompose(current.dir, current.app, "stop"))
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
    if (current && (action === "disable" || action === "remove")) {
      if (current.app.manual) {
        yield* Console.log("Access revoked. Stop the manual deployment in your hosting environment.")
      } else yield* runCompose(current.dir, current.app, action === "disable" ? "stop" : "down")
    }
    yield* Console.log(JSON.stringify(changed, null, 2))
  }
)

/** @internal */
export const reconcile = Effect.fn("Applications.reconcile")(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const rows = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(yield* host.request({ action: "list" }))
  yield* Effect.forEach(
    rows,
    Effect.fnUntraced(function*(row) {
      if (row.pending) return
      const path = root(host) + "/" + row.id
      yield* recover(host, row)
      const current = (yield* active(path)) ?? (row.status === "removed" ? yield* active(path, "pending") : undefined)
      if (!current) return
      if (!current.app.manual) {
        const marker = path + "/observed"
        const postgres = row.status === "active" ? yield* host.postgres : ""
        const state = row.status + row.revision + postgres
        const observed = (yield* fs.exists(marker)) && (yield* fs.readFileString(marker)) === state
        if (!observed) {
          if (row.status === "active") {
            const started = yield* Effect.isSuccess(start(host, current.dir, current.app))
            if (!started) {
              if (row.healthy) {
                yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy: false })
              }
              return yield* Console.error("Could not start " + row.slug + ". Check Compose logs.")
            }
          }
          if (row.status === "disabled" || row.status === "removed") {
            yield* runCompose(current.dir, current.app, row.status === "disabled" ? "stop" : "down")
          }
          yield* writeText(marker, state)
        }
      }
      if (row.status === "active") {
        const healthy = yield* Effect.isSuccess(checkOrigin(current.app))
        if (row.healthy !== healthy) {
          yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy })
        }
      }
    }),
    { concurrency: 4, discard: true }
  )
})

/** @internal */
export const stopApplications = Effect.fn("Applications.stop")(function*(project: string) {
  const fs = yield* FileSystem.FileSystem
  const directory = "state/applications/" + project
  if (!(yield* fs.exists(directory))) return
  for (const id of yield* fs.readDirectory(directory)) {
    if (!Schema.is(Deployment.fields.id)(id)) continue
    const path = directory + "/" + id
    const current = (yield* active(path, "pending")) ?? (yield* active(path))
    if (!current || current.app.manual) continue
    yield* runCompose(current.dir, current.app, "stop")
    yield* fs.remove(path + "/observed", { force: true })
  }
})
