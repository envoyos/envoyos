/**
 * File transfers and owner library routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { libraryGroup, storageGroup } from "@envoyos/api/Storage"
import { Database } from "@envoyos/database/Database"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import type { Access } from "@envoyos/storage/Contract"
import { download } from "@envoyos/storage/Downloads"
import { catalog, lookup, mutate, statistics } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import * as Uploads from "@envoyos/storage/uploads/Uploads"
import { Clock, Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { IncomingMessage } from "node:http"

import { prepareUpload } from "../processing/Uploads.ts"
import { authorize } from "./Access.ts"

const failure = (error: unknown) => {
  const reject = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))
  if (error instanceof Unauthorized) return reject(401, "Unauthorized")
  if (error instanceof Uploads.UploadError) {
    const status = error.reason === "QuotaExceeded" || error.reason === "Unscannable"
      ? 413
      : error.reason === "Invalid"
      ? 400
      : 409
    return reject(status, error.reason)
  }
  return reject(503, "Unavailable")
}

const run = Effect.fnUntraced(
  function*<A, E, R>(
    apps: ReadonlyArray<string>,
    app: string | undefined,
    action: Parameters<typeof authorize>[3],
    work: (access: Access) => Effect.Effect<A, E, R>,
    target?: string
  ) {
    const request = yield* HttpServerRequest.HttpServerRequest
    const access = yield* authorize(request, apps, app, action, target)
    return yield* work(access)
  },
  Effect.catch(failure)
)

/**
 * Builds transfer endpoints for an application or the share host.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transfers = (apps: ReadonlyArray<string>, app?: string) => {
  const id = "storage:" + (app ?? "share")
  const group = storageGroup(id).prefix(app ? `/${app}/storage` : "/storage")
  const upload = <A, E, R>(work: (access: Access) => Effect.Effect<A, E, R>) => run(apps, app, "upload", work)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (h) => h.handleAll({
    start: ({ payload }) => upload((a) => Uploads.start(a, payload)),
    status: ({ params }) => upload((a) => Uploads.status(a, params.id)),
    sign: ({ params, payload }) => upload((a) => Uploads.sign(a, params.id, payload.number)),
    abort: ({ params }) => upload((a) => Uploads.abort(a, params.id)),
    complete: ({ params, request }) => upload((a) => {
      // The socket stays quiet while the provider copy is hashed.
      if (request.source instanceof IncomingMessage) request.source.setTimeout(3600000)
      return Uploads.complete(a, params.id, prepareUpload)
    }),
    content: ({ params, request }) => {
      const mode = new URL(request.url, "https://localhost").searchParams.get("download") === "1"
        ? "download"
        : "preview"
      return run(apps, app, mode, (a) => download(a, params.id, mode, request.headers.range), params.id)
    },
    collection: ({ params }) =>
      run(apps, app, "collection", (a) => Effect.gen(function*() {
        const db = yield* Database
        return yield* db.transaction((tx) => Effect.gen(function*() {
          yield* a.check(tx, "use", 0)
          return yield* catalog(tx, a, yield* Clock.currentTimeMillis, { collectionId: params.id })
        }))
      }), params.id)
  }))
  return { group, layer }
}

/**
 * Builds the version and object listing routes for one application.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const library = (app: string) => {
  const id = "library:" + app
  const group = libraryGroup(id).prefix(`/${app}/storage`)
  const owner = <A, E, R>(work: (access: Access) => Effect.Effect<A, E, R>) => run([app], app, "manage", work)
  const list = (target?: string, versions = false) => owner((a) => Effect.gen(function*() {
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const file = target ? yield* lookup(tx, a, target, now) : undefined
      if (target && !file) return yield* denied
      return yield* catalog(tx, a, now, !file ? undefined : versions ? { rootId: file.rootId } : { sourceId: file.id })
    }))
  }))
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (h) => h.handleAll({
    objects: () => list(),
    versions: ({ params }) => list(params.id, true),
    derivatives: ({ params }) => list(params.id),
    usage: () => owner((a) => Effect.gen(function*() {
      const db = yield* Database
      const provider = yield* StorageProvider
      return { ...yield* db.transaction((tx) => statistics(tx, a)), locations: provider.locations }
    })),
    direct: ({ params }) => owner((a) => download(a, params.id, "direct")),
    move: ({ params, payload }) => owner((a) => mutate(a, params.id, payload, a)),
    remove: ({ params }) => owner((a) => mutate(a, params.id, "delete", a))
  }))
  return { group, layer }
}
