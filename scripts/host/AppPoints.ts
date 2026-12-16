/**
 * Local app points pair a closed database with the signed release and its private settings.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint, Release } from "@envoyos/applications/Release"
import { Point, type PointRequest, type Points } from "@envoyos/protocol/AppPoints"
import { Clock, Effect, FileSystem, Schema } from "effect"

import { attach, checkOrigin, type Deployment, migrate, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { route } from "./AppRoutes.ts"
import { environment, saved, settingsFor } from "./AppSettings.ts"
import { verifyPool } from "./AppStartup.ts"
import { active, summary } from "./AppState.ts"
import { write, writeText } from "./Installation.ts"
import { discard, ownsPoint, replace, snapshot, storedPoints } from "./PointDatabase.ts"

const record = Schema.Struct({
  point: Point,
  publisher: fingerprint,
  digest: fingerprint,
  schema: Release.fields.schema,
  settings: Schema.Record(Schema.String, Schema.String)
})

const directory = (host: OperatorHost, id: string) => "state/applications/" + host.project + "/" + id
const file = (host: OperatorHost, id: string, point: string) => directory(host, id) + "/points/" + point + ".json"

const load = Effect.fnUntraced(function*(host: OperatorHost, id: string, key: string) {
  const fs = yield* FileSystem.FileSystem
  const entry = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(record))(
    yield* fs.readFileString(file(host, id, key))
  )
  if (entry.point.id !== id || entry.point.point !== key) return yield* Effect.fail("Recovery point identity changed.")
  return entry
})

/** @internal */
export const points = Effect.fnUntraced(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const stored = yield* storedPoints(yield* host.postgres)
  const entries: Array<typeof Point.Type> = []
  for (const { name, point } of stored) {
    const raw = name.slice(4, 36)
    const id = [raw.slice(0, 8), raw.slice(8, 12), raw.slice(12, 16), raw.slice(16, 20), raw.slice(20)].join("-")
    if (
      !Schema.is(Point.fields.id)(id) || !ownsPoint(id, { name, point }) || !(yield* fs.exists(file(host, id, point)))
    ) continue
    entries.push((yield* load(host, id, point)).point)
  }
  return entries.sort((a, b) => b.at - a.at) satisfies typeof Points.Type
})

const capture = Effect.fnUntraced(
  function*(
    host: OperatorHost,
    app: Deployment,
    dir: string,
    key: string,
    reason: typeof Point.Type["reason"],
    keep?: string
  ) {
    const fs = yield* FileSystem.FileSystem
    const postgres = yield* host.postgres
    const current = (yield* points(host)).filter((row) => row.id === app.id)
    if (current.some((row) => row.point === key)) return

    const { release, publisher, digest } = yield* readSigned(dir + "/release.json")
    if (release.image !== app.image || release.manifest.id !== app.slug) {
      return yield* Effect.fail("The recorded release changed.")
    }
    const settings = yield* saved(dir)
    yield* fs.makeDirectory(directory(host, app.id) + "/points", { recursive: true, mode: 0o700 })
    const bytes = yield* snapshot(postgres, app.id, key)
    const point = {
      id: app.id,
      slug: app.slug,
      version: app.version,
      at: yield* Clock.currentTimeMillis,
      bytes,
      point: key,
      reason
    }
    yield* write(file(host, app.id, key), { point, publisher, digest, schema: release.schema, settings }).pipe(
      Effect.tapError(() => discard(postgres, app.id, key))
    )

    // Automatic maintenance cannot expire a manual point, or a safety point in use.
    const prior = current.filter((row) => row.reason === reason)
    for (const old of prior.slice(reason === "safety" ? 0 : 1)) {
      if (old.point === keep) continue
      yield* discard(postgres, app.id, old.point)
      yield* fs.remove(file(host, app.id, old.point))
    }
  }
)

const installed = Effect.fnUntraced(function*(host: OperatorHost, id: string, slug: string) {
  const current = yield* active(directory(host, id))
  if (
    !current || current.app.manual || Boolean(current.app.managed) !== host.managed || current.app.id !== id ||
    current.app.slug !== slug ||
    current.app.project !== host.project
  ) {
    return yield* Effect.fail("The application is not managed by this host.")
  }
  return current
})

/** @internal */
export const beforeUpdate = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment, operation: string) {
  const { dir } = yield* installed(host, app.id, app.slug)
  yield* runCompose(dir, app, "stop")
  yield* capture(host, app, dir, operation, "update")
})

/** @internal */
export const rollbackUpdate = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment, operation: string) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(file(host, app.id, operation)))) return
  const { dir } = yield* installed(host, app.id, app.slug)
  const { digest } = yield* readSigned(dir + "/release.json")
  const entry = yield* load(host, app.id, operation)
  if (entry.digest !== digest || entry.point.reason !== "update" || entry.point.slug !== app.slug) {
    return yield* Effect.fail("The rollback point does not match the previous release.")
  }
  yield* replace(yield* host.postgres, app.id, operation)
})

/** @internal */
export const purgePoints = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment) {
  yield* installed(host, app.id, app.slug)
  const postgres = yield* host.postgres
  for (const row of yield* storedPoints(postgres)) {
    if (ownsPoint(app.id, row)) yield* discard(postgres, app.id, row.point)
  }
})

/** @internal */
export const runPoint = Effect.fn("Agent.runPoint")(
  function*(host: OperatorHost, request: typeof PointRequest.Type, ticket: string) {
    const fs = yield* FileSystem.FileSystem
    if (!host.managed) return yield* Effect.fail("Restore points require the Console agent.")
    const { id, slug, revision } = request
    const { app, dir } = yield* installed(host, id, slug)
    const root = directory(host, id)
    const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug }))
    const { release, publisher, digest } = yield* readSigned(dir + "/release.json")
    if (
      row.id !== id || row.revision !== revision || row.pending || row.status !== "active" || row.digest !== digest ||
      app.image !== row.image || app.origin !== row.origin || release.image !== app.image ||
      release.manifest.id !== slug
    ) {
      return yield* Effect.fail("Refresh the active application before continuing.")
    }
    const postgres = yield* host.postgres
    const stopped = yield* fs.exists(root + "/stopped")
    const start = Effect.gen(function*() {
      if (stopped) return
      yield* runCompose(dir, app, "up", "-d", "--wait", "--wait-timeout", "120")
      yield* route(host, app, true)
      yield* checkOrigin(app)
    })
    if (request.action === "snapshot") {
      yield* runCompose(dir, app, "stop")
      yield* capture(host, app, dir, ticket, "manual").pipe(Effect.tapError(() => start))
      return yield* start
    }
    if (request.confirm !== slug || request.point === ticket) {
      return yield* Effect.fail("Type the exact application name.")
    }
    yield* verifyPool(postgres, dir, app)
    const selected = yield* load(host, id, request.point)
    if (
      selected.publisher !== publisher || selected.point.slug !== slug || selected.schema.max < release.schema.min ||
      selected.schema.min > release.schema.max
    ) {
      return yield* Effect.fail("Choose a point compatible with the current publisher and schema.")
    }
    const fields = settingsFor(release, publisher)
    const next = yield* environment(fields, selected.settings, {})
    yield* attach(postgres, app)
    yield* runCompose(dir, app, "stop")
    yield* capture(host, app, dir, ticket, "safety", request.point).pipe(Effect.tapError(() => start))
    const safety = yield* load(host, id, ticket).pipe(Effect.tapError(() => start))
    const original = yield* environment(fields, safety.settings, {}).pipe(Effect.tapError(() => start))

    yield* replace(postgres, id, request.point).pipe(Effect.tapError(() => start))
    yield* Effect.gen(function*() {
      yield* writeText(dir + "/settings.env", next)
      yield* migrate(postgres, dir, app, yield* fs.readFileString(root + "/migrator"))
      yield* start
    }).pipe(Effect.tapError(() => Effect.gen(function*() {
      yield* runCompose(dir, app, "stop")
      yield* replace(postgres, id, ticket)
      yield* writeText(dir + "/settings.env", original)
      yield* start
    })))
  }
)
