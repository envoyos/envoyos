/**
 * Local app points pair a closed database with the signed release and its private settings.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint, Release } from "@envoyos/applications/Release"
import { Point, type Points } from "@envoyos/protocol/AppPoints"
import { Clock, Effect, FileSystem, Schema } from "effect"

import { type Deployment, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { saved } from "./AppSettings.ts"
import { active } from "./AppState.ts"
import { HostStateInvalid, ReleaseRejected } from "./HostError.ts"
import { write } from "./Installation.ts"
import { discard, ownsPoint, replace, snapshot, storedPoints } from "./PointDatabase.ts"

const record = Schema.Struct({
  point: Point,
  publisher: fingerprint,
  digest: fingerprint,
  schema: Release.fields.schema,
  settings: Schema.Record(Schema.String, Schema.String)
})

/**
 * The state directory of one application.
 * @internal
 */
export const directory = (host: OperatorHost, id: string) => "state/applications/" + host.project + "/" + id
const file = (host: OperatorHost, id: string, point: string) => directory(host, id) + "/points/" + point + ".json"

const recorded = Effect.fnUntraced(function*(path: string) {
  const fs = yield* FileSystem.FileSystem

  return yield* fs.exists(path).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot check the recovery point record.", file: path }))
  )
})

/**
 * Load a recovery point record.
 * @internal
 */
export const load = Effect.fnUntraced(function*(host: OperatorHost, id: string, key: string) {
  const fs = yield* FileSystem.FileSystem
  const path = file(host, id, key)
  const entry = yield* fs.readFileString(path).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(record))),
    Effect.mapError(() => new HostStateInvalid({ message: "The recovery point record is unreadable.", file: path }))
  )
  if (entry.point.id !== id || entry.point.point !== key) {
    return yield* new HostStateInvalid({ message: "Recovery point identity changed.", file: path })
  }
  return entry
})

/**
 * The recovery points of every application.
 * @internal
 */
export const points = Effect.fnUntraced(function*(host: OperatorHost) {
  const stored = yield* storedPoints(yield* host.postgres)
  const entries: Array<typeof Point.Type> = []
  for (const { name, point } of stored) {
    const raw = name.slice(4, 36)
    const id = [raw.slice(0, 8), raw.slice(8, 12), raw.slice(12, 16), raw.slice(16, 20), raw.slice(20)].join("-")
    if (
      !Schema.is(Point.fields.id)(id) || !ownsPoint(id, { name, point }) || !(yield* recorded(file(host, id, point)))
    ) continue
    entries.push((yield* load(host, id, point)).point)
  }
  return entries.sort((a, b) => b.at - a.at) satisfies typeof Points.Type
})

/**
 * Capture a recovery point and record it.
 * @internal
 */
export const capture = Effect.fnUntraced(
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
      return yield* new ReleaseRejected({ message: "The recorded release changed.", reason: "Mismatch" })
    }
    const settings = yield* saved(dir)
    const pointsDirectory = directory(host, app.id) + "/points"
    yield* fs.makeDirectory(pointsDirectory, { recursive: true, mode: 0o700 }).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot create the recovery point directory.", file: pointsDirectory })
      )
    )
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

    // Retain the newest verified copy of each class and never drop a point being restored.
    let retained = point.bytes
    const seen = new Set([reason])
    const optional = []
    for (const old of current) {
      if (seen.has(old.reason) && old.point !== keep) {
        optional.push(old)
        continue
      }
      seen.add(old.reason)
      retained += old.bytes
    }

    const second = new Set<string>()
    for (const old of optional) {
      if (
        old.reason !== "safety" && !second.has(old.reason) &&
        point.at - old.at <= 30 * 86400000 && retained + old.bytes <= 8 * 1024 ** 3
      ) {
        retained += old.bytes
        second.add(old.reason)
        continue
      }
      yield* discard(postgres, app.id, old.point)
      yield* fs.remove(file(host, app.id, old.point)).pipe(
        Effect.mapError(() =>
          new HostStateInvalid({
            message: "Cannot remove an old recovery point record.",
            file: file(host, app.id, old.point)
          })
        )
      )
    }
  }
)

/**
 * The installed deployment of an app this host may take points of.
 * @internal
 */
export const installed = Effect.fnUntraced(function*(host: OperatorHost, id: string, slug: string) {
  const current = yield* active(directory(host, id))
  if (
    !current || current.app.manual || Boolean(current.app.managed) !== host.managed || current.app.id !== id ||
    current.app.slug !== slug ||
    current.app.project !== host.project
  ) {
    return yield* new HostStateInvalid({
      message: "The application is not managed by this host.",
      file: directory(host, id)
    })
  }
  return current
})

/**
 * Stop the app and capture a point before an update.
 * @internal
 */
export const beforeUpdate = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment, operation: string) {
  const { dir } = yield* installed(host, app.id, app.slug)
  yield* runCompose(dir, app, "stop")
  yield* capture(host, app, dir, operation, "update")
})

/**
 * Restore the point taken before a failed update.
 * @internal
 */
export const rollbackUpdate = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment, operation: string) {
  if (!(yield* recorded(file(host, app.id, operation)))) return
  const { dir } = yield* installed(host, app.id, app.slug)
  const { digest } = yield* readSigned(dir + "/release.json")
  const entry = yield* load(host, app.id, operation)
  if (entry.digest !== digest || entry.point.reason !== "update" || entry.point.slug !== app.slug) {
    return yield* new ReleaseRejected({
      message: "The rollback point does not match the previous release.",
      reason: "Mismatch"
    })
  }
  yield* replace(yield* host.postgres, app.id, operation)
})

/**
 * Drop every recovery point of an app.
 * @internal
 */
export const purgePoints = Effect.fnUntraced(function*(host: OperatorHost, app: Deployment) {
  yield* installed(host, app.id, app.slug)
  const postgres = yield* host.postgres
  for (const row of yield* storedPoints(postgres)) {
    if (ownsPoint(app.id, row)) yield* discard(postgres, app.id, row.point)
  }
})
