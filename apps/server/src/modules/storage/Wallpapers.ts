/**
 * Private Home packages use the owner's native object quota and backup namespace.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { maxBytes } from "@envoyos/protocol/WallpaperArchive"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { downloadHeaders } from "@envoyos/storage/Downloads"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { charge, release } from "@envoyos/storage/uploads/Native"
import { ByteSize, Effect, Layer, Option, Schema, Semaphore } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import { session } from "../identity/BrowserSession.ts"

const path = "/system/wallpapers"
const contentType = "application/zip"
const isUuid = Schema.is(Uuid)

/**
 * Authenticate before buffering the archive. Only Home opens the ZIP and validates its manifest.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function wallpaperTransfers(apps: ReadonlyArray<string>) {
  const slots = Semaphore.makeUnsafe(2)

  const transfer = Effect.fnUntraced(
    function*(action: "upload" | "download" | "remove") {
      const request = yield* HttpServerRequest.HttpServerRequest
      const owner = yield* session(
        apps,
        "system",
        () => CurrentActor.use((actor) => actor ? Effect.succeed(actor.id) : Effect.fail(new Unauthorized()))
      )
      const db = yield* Database
      const storage = (yield* StorageProvider).product("system")
      const id = action === "upload"
        ? randomUUID()
        : new URL(request.url, "https://" + request.headers.host).searchParams.get("id")

      if (!isUuid(id)) return HttpServerResponse.empty({ status: 400 })

      const key = "wallpapers/" + owner + "/" + id + ".envoywall"
      const target = { app: "system", owner, key }

      if (action === "download") {
        const { body } = yield* storage.get(key)

        return HttpServerResponse.uint8Array(body, {
          contentType,
          headers: downloadHeaders(id + ".envoywall", contentType, "attachment")
        })
      }

      if (action === "remove") {
        yield* release(db, target, storage.remove(key))

        return HttpServerResponse.empty({ status: 204 })
      }

      if (request.headers["content-type"] !== contentType) return HttpServerResponse.empty({ status: 415 })
      if (Number(request.headers["content-length"]) > maxBytes) return HttpServerResponse.empty({ status: 413 })

      const buffer = yield* request.arrayBuffer.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(maxBytes))
      )
      const body = new Uint8Array(buffer)

      if (body.byteLength > maxBytes) return HttpServerResponse.empty({ status: 413 })
      if (body[0] !== 0x50 || body[1] !== 0x4b || body[2] !== 3 || body[3] !== 4) {
        return HttpServerResponse.empty({ status: 400 })
      }

      // A slow upload can outlive the session that started it. The quota reservation and the provider write each
      // run after this check commits.
      yield* session(
        apps,
        "system",
        () => CurrentActor.use((actor) => actor?.id === owner ? Effect.void : Effect.fail(new Unauthorized()))
      )
      yield* charge(db, target, body.byteLength, storage.put(key, body, contentType), storage.remove(key))

      return HttpServerResponse.jsonUnsafe({ id }, { status: 201 })
    },
    slots.withPermitsIfAvailable(1),
    Effect.map(Option.getOrElse(() => HttpServerResponse.empty({ status: 503 }))),
    Effect.catchTag("Unauthorized", () => Effect.succeed(HttpServerResponse.empty({ status: 401 }))),
    Effect.catchTag("NativeQuotaExceeded", () => Effect.succeed(HttpServerResponse.empty({ status: 507 }))),
    Effect.catchTag("Conflict", () => Effect.succeed(HttpServerResponse.empty({ status: 409 }))),
    // Only a body over the limit is too large. A reset connection or a malformed body is a bad request.
    Effect.catchTag("HttpServerError", (error) =>
      Effect.succeed(
        HttpServerResponse.empty({
          status: error.reason._tag === "RequestParseError" && error.reason.reason === "BodyTooLarge" ? 413 : 400
        })
      )),
    Effect.catchTag("ProviderError", (error) => {
      if (error.reason === "Missing") return Effect.succeed(HttpServerResponse.empty({ status: 404 }))
      if (error.reason === "Invalid") return Effect.succeed(HttpServerResponse.empty({ status: 400 }))

      return Effect.fail(error)
    })
  )

  return Layer.mergeAll(
    HttpRouter.add("GET", path, transfer("download")),
    HttpRouter.add("POST", path, transfer("upload")),
    HttpRouter.add("POST", `${path}/remove`, transfer("remove"))
  )
}
