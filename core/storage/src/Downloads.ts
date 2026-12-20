/**
 * Permission-checked downloads and byte ranges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect } from "effect"
import { HttpServerResponse } from "effect/http"

import { contentDisposition } from "./ContentDisposition.ts"
import type { Access } from "./Contract.ts"
import { lookup } from "./Objects.ts"
import { StorageProvider } from "./provider/StorageProvider.ts"

/**
 * Parses one HTTP byte range into inclusive offsets. Returns `undefined` for an unsatisfiable range.
 *
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function byteRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!match || (!match[1] && !match[2]) || !size) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end || start >= size) return
  return { start, end }
}

const safe =
  /^(?:image\/(?:png|jpeg|gif|webp|avif)|audio\/(?:mpeg|ogg|wav|mp4|webm)|video\/(?:mp4|webm|ogg)|text\/plain)$/

/**
 * Checks current access before issuing a signed URL or streaming a preview or attachment. A single byte range
 * returns 206, or 416 when it cannot be satisfied. Any other range header is ignored and the whole file is sent.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const download = Effect.fn("Storage.download")(
  function*(access: Access, id: ObjectId, mode: "direct" | "preview" | "download", header?: string) {
    const db = yield* Database
    const provider = yield* StorageProvider
    const row = yield* db.transaction((tx) => Effect.gen(function*() {
      const file = yield* lookup(tx, access, id, yield* Clock.currentTimeMillis)
      if (!file) return yield* new Missing()
      yield* access.check(tx, "use", 0)
      return file
    }))
    const { key, location, name, mediaType, bytes } = row
    if (mode === "direct") return HttpServerResponse.jsonUnsafe({ url: yield* provider.signRead(location, key, name) })

    // RFC 9110 lets a server ignore a range it does not support, such as several ranges, and send the whole body.
    const single = header !== undefined && /^bytes=\d*-\d*$/.test(header)
    const range = single ? byteRange(header, bytes) : undefined
    if (single && !range) {
      return HttpServerResponse.empty({ status: 416, headers: { "content-range": "bytes */" + bytes } })
    }
    const inline = mode === "preview" && safe.test(mediaType)
    return HttpServerResponse.stream(yield* provider.read(location, key, range), {
      status: range ? 206 : 200,
      headers: {
        "content-type": inline ? mediaType : "application/octet-stream",
        "content-disposition": contentDisposition(inline ? "inline" : "attachment", name),
        "content-security-policy": "default-src 'none'; sandbox",
        "accept-ranges": "bytes",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-length": String(range ? range.end - range.start + 1 : bytes),
        ...(range ? { "content-range": "bytes " + range.start + "-" + range.end + "/" + bytes } : {})
      }
    })
  }
)
