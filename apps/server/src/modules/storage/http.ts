/**
 * File transfers and owner library routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { libraryGroup, shareStorage, storageGroup } from "@envoyos/api/Storage"
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import type { Access } from "@envoyos/storage/Contract"
import { download } from "@envoyos/storage/Downloads"
import { catalog, lookup, mutate, statistics } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import * as Uploads from "@envoyos/storage/uploads/Uploads"
import { Clock, Effect } from "effect"
import type { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { IncomingMessage } from "node:http"

import * as Failure from "../../platform/http/Failure.ts"
import { prepareUpload } from "../processing/Uploads.ts"
import { ownerAccess, shareAccess } from "./Access.ts"
import * as StorageFailure from "./Failure.ts"

type Request = HttpServerRequest.HttpServerRequest

const declared = Failure.declare(StorageFailure.upload)

const mode = (request: Request) =>
  new URL(request.url, "https://localhost").searchParams.get("download") === "1" ? "download" : "preview"

// The socket stays quiet while the provider copy is hashed.
const completion = (access: Access, id: string, request: Request) => {
  if (request.source instanceof IncomingMessage) request.source.setTimeout(3600000)

  return Uploads.complete(access, id, prepareUpload)
}

const collection = Effect.fnUntraced(function*(access: Access, id: string) {
  const db = yield* Database

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* access.check(tx, "use", 0)

      return yield* catalog(tx, access, yield* Clock.currentTimeMillis, { collectionId: id })
    })
  )
})

/**
 * Builds the transfer endpoints of one application for its owner.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transfers = (apps: ReadonlyArray<string>, app: string) => {
  const group = storageGroup(app).prefix(`/${app}/storage`)
  const owner = <A, E, R>(work: (access: Access) => Effect.Effect<A, E, R>) =>
    ownerAccess(apps, app).pipe(Effect.flatMap(work), declared)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    `storage:${app}`,
    (handlers) =>
      handlers.handleAll({
        start: ({ payload }) => owner((access) => Uploads.start(access, payload)),
        status: ({ params }) => owner((access) => Uploads.status(access, params.id)),
        sign: ({ params, payload }) => owner((access) => Uploads.sign(access, params.id, payload.number)),
        abort: ({ params }) => owner((access) => Uploads.abort(access, params.id)),
        complete: ({ params, request }) => owner((access) => completion(access, params.id, request)),
        content: ({ params, request }) =>
          owner((access) => download(access, params.id, mode(request), request.headers.range)),
        collection: ({ params }) => owner((access) => collection(access, params.id))
      })
  )

  return { group, layer }
}

/**
 * Builds the transfer endpoints of the share host. Each one checks the redeemed share for its own action.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const shareTransfers = (apps: ReadonlyArray<string>) => {
  const group = shareStorage.prefix("/storage")
  const upload = <A, E, R>(work: (access: Access) => Effect.Effect<A, E, R>) =>
    shareAccess(apps, "upload").pipe(Effect.flatMap(work), declared)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    "shareStorage",
    (handlers) =>
      handlers.handleAll({
        start: ({ payload }) => upload((access) => Uploads.start(access, payload)),
        status: ({ params }) => upload((access) => Uploads.status(access, params.id)),
        sign: ({ params, payload }) => upload((access) => Uploads.sign(access, params.id, payload.number)),
        abort: ({ params }) => upload((access) => Uploads.abort(access, params.id)),
        complete: ({ params, request }) => upload((access) => completion(access, params.id, request)),
        content: ({ params, request }) => {
          const read = mode(request)

          return shareAccess(apps, read, params.id).pipe(
            Effect.flatMap((access) => download(access, params.id, read, request.headers.range)),
            declared
          )
        },
        collection: ({ params }) =>
          shareAccess(apps, "collection", params.id).pipe(
            Effect.flatMap((access) => collection(access, params.id)),
            declared
          )
      })
  )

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
  const group = libraryGroup(app).prefix(`/${app}/storage`)
  const owner = <A, E, R>(work: (access: Access) => Effect.Effect<A, E, R>) =>
    ownerAccess([app], app).pipe(Effect.flatMap(work), declared)

  const list = (target?: ObjectId, versions = false) =>
    owner((access) =>
      Effect.gen(function*() {
        const db = yield* Database

        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const now = yield* Clock.currentTimeMillis
            if (!target) return yield* catalog(tx, access, now)

            const file = yield* lookup(tx, access, target, now)
            if (!file) return yield* new Missing()

            return yield* catalog(tx, access, now, versions ? { rootId: file.rootId } : { sourceId: file.id })
          })
        )
      })
    )

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    `library:${app}`,
    (handlers) =>
      handlers.handleAll({
        objects: () => list(),
        versions: ({ params }) => list(params.id, true),
        derivatives: ({ params }) => list(params.id),
        usage: () =>
          owner((access) =>
            Effect.gen(function*() {
              const db = yield* Database
              const provider = yield* StorageProvider

              return { ...yield* db.transaction((tx) => statistics(tx, access)), locations: provider.locations }
            })
          ),
        direct: ({ params }) => owner((access) => download(access, params.id, "direct")),
        move: ({ params, payload }) => owner((access) => mutate(access, params.id, payload, access)),
        remove: ({ params }) => owner((access) => mutate(access, params.id, "delete", access))
      })
  )

  return { group, layer }
}
