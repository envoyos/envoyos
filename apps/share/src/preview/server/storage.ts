/**
 * Storage on the share host, served from the world: file and collection reads for a redeemed link, and resumable
 * uploads through a drop. A signed part URL points at the preview's part sink, which waits a moment per part so a
 * reviewer can pause between parts. Pausing interrupts the client; resuming reads the parts the sink kept.
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentGrant } from "@envoyos/api/Security"
import { previewOrigin } from "@envoyos/client/Connection"
import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Missing, PayloadTooLarge, Unavailable } from "@envoyos/sdk/Errors"
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { scanLimit } from "../../features/share/model/presentation.ts"
import { abortUpload, completeUpload, failUpload, receivePart, startUpload } from "../actions/share.ts"
import { linkOf, type World } from "../world/share.ts"
import { ShareApi } from "./api.ts"
import { collectionOf, transferOf } from "./fixtures.ts"

const world = Store.read<World>()

const partPath = "/preview/parts/"

/**
 * How long the part sink takes per part, by the panel's `uploadSpeed` toggle.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const partDelay = { normal: Duration.millis(700), slow: Duration.seconds(3) } as const

const dropLink = Effect.gen(function*() {
  const grant = yield* CurrentGrant
  const link = linkOf(yield* world, grant.id)!

  if (link.kind !== "drop" || !link.actions.includes("upload")) return yield* new Forbidden({})

  return link
})

const uploadOf = Effect.fnUntraced(function*(id: string) {
  const link = yield* dropLink
  const upload = (yield* world).uploads.find((candidate) => candidate.id === id && candidate.linkId === link.id)
  if (!upload) return yield* new Missing({})

  return upload
})

// A file the link reads: its own file, or one in its collection.
const readable = Effect.fnUntraced(function*(id: string) {
  const grant = yield* CurrentGrant
  const current = yield* world
  const link = linkOf(current, grant.id)!
  const file = current.files.find((candidate) =>
    candidate.id === id && (link.kind === "file" && link.target === id ||
      link.kind === "collection" && candidate.collectionId === link.target)
  )
  if (!file) return yield* new Missing({})

  return { link, file }
})

/**
 * The `shareStorage` group.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const storage = HttpApiBuilder.group(ShareApi, "shareStorage", (handlers) =>
  handlers.handleAll({
    start: Effect.fnUntraced(function*({ payload }) {
      const link = yield* dropLink
      const same = (yield* world).uploads.find((upload) => upload.linkId === link.id && upload.key === payload.key)
      if (same) return transferOf(same)

      const next = yield* Store.act(
        startUpload,
        link.id,
        payload.key,
        payload.name,
        payload.mediaType,
        payload.bytes,
        payload.sha256
      )

      return transferOf(next.uploads.at(-1)!)
    }),
    status: ({ params }) => Effect.map(uploadOf(params.id), transferOf),
    sign: Effect.fnUntraced(function*({ params, payload }) {
      const upload = yield* uploadOf(params.id)
      if (upload.state !== "pending") return yield* new Conflict({})

      return { url: previewOrigin + partPath + upload.id + "/" + payload.number }
    }),
    abort: Effect.fnUntraced(function*({ params }) {
      const upload = yield* uploadOf(params.id)
      if (upload.state === "pending") yield* Store.act(abortUpload, upload.id)

      return { ok: true as const }
    }),
    complete: Effect.fnUntraced(function*({ params }) {
      const upload = yield* uploadOf(params.id)
      const link = linkOf(yield* world, upload.linkId)!
      const parts = Math.max(1, Math.ceil(upload.bytes / upload.partSize))

      if (upload.state === "completed") return { id: upload.objectId as ObjectId }
      if (upload.received.length < parts) return yield* new Conflict({})
      // The host scans each file in memory before the owner sees it.
      if (link.refusesUploads || upload.bytes > scanLimit) {
        yield* Store.act(failUpload, upload.id)
        return yield* new PayloadTooLarge({})
      }

      yield* Store.act(completeUpload, upload.id)
      return { id: upload.objectId as ObjectId }
    }),
    content: Effect.fnUntraced(function*({ params, request }) {
      const { file, link } = yield* readable(params.id)
      const download = new URL(request.url, previewOrigin).searchParams.get("download") === "1"
      if (!download && link.previewFails) return yield* new Unavailable({})

      return HttpServerResponse.text(file.content, {
        contentType: file.mediaType,
        headers: download
          ? { "content-disposition": "attachment; filename=\"" + encodeURIComponent(file.name) + "\"" }
          : {}
      })
    }),
    collection: Effect.fnUntraced(function*({ params }) {
      const grant = yield* CurrentGrant
      const link = linkOf(yield* world, grant.id)!
      if (link.kind !== "collection" || link.target !== params.id) return yield* new Missing({})
      if (link.previewFails) return yield* new Unavailable({})

      return collectionOf(yield* world, params.id)
    })
  }))

/**
 * The object store's side of a signed part URL. It answers without a body, as an object store does.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const parts = HttpRouter.add(
  "PUT",
  "/preview/parts/:id/:number",
  Effect.gen(function*() {
    const { id, number } = yield* HttpRouter.params
    const request = yield* HttpServerRequest.HttpServerRequest
    const { toggles } = yield* Store.settings
    yield* Effect.orDie(request.arrayBuffer)
    yield* Effect.sleep(toggles.uploadSpeed === "slow" ? partDelay.slow : partDelay.normal)

    return yield* Store.act(receivePart, id ?? "", Number(number)).pipe(
      Effect.as(HttpServerResponse.empty({ status: 200 })),
      Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 404 })))
    )
  })
)
