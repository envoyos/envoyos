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
 * What a download sends for a `Range` header: the whole file, one inclusive span, or a 416.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ByteRange =
  | { readonly _tag: "Full" }
  | { readonly _tag: "Partial"; readonly start: number; readonly end: number }
  | { readonly _tag: "Unsatisfiable" }

const full: ByteRange = { _tag: "Full" }
const unsatisfiable: ByteRange = { _tag: "Unsatisfiable" }

/**
 * Reads one `Range` header against a file of `size` bytes, as RFC 9110 section 14 describes. A single
 * `bytes=first-last`, `bytes=first-` or `bytes=-suffix` range is honored, clamped to the file. A range that starts
 * past the end, an empty suffix and any range of an empty file are unsatisfiable. Every other header is ignored and
 * the whole file is sent: several ranges, another unit, a last byte before the first, and a range whose `If-Range`
 * does not name the current `etag`, since a date never matches a strong validator.
 *
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const byteRange = (
  header: string | undefined,
  size: number,
  validator?: { readonly ifRange: string | undefined; readonly etag: string }
): ByteRange => {
  const match = header === undefined ? null : /^bytes=(\d{0,16})-(\d{0,16})$/.exec(header)
  if (!match || (!match[1] && !match[2])) return full
  if (validator?.ifRange !== undefined && validator.ifRange !== validator.etag) return full

  if (!match[1]) {
    const suffix = Number(match[2])
    if (!suffix || !size) return unsatisfiable

    return { _tag: "Partial", start: Math.max(0, size - suffix), end: size - 1 }
  }

  const start = Number(match[1])
  const last = match[2] ? Number(match[2]) : undefined
  if (last !== undefined && last < start) return full
  if (start >= size) return unsatisfiable

  return { _tag: "Partial", start, end: Math.min(size - 1, last ?? size - 1) }
}

/**
 * The headers every file download sends, from the managed route, the local disk route and Home's wallpapers: the
 * content type and disposition, no caching or sniffing, and a sandbox so a file opened in the browser runs nothing.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const downloadHeaders = (name: string, contentType: string, disposition: "inline" | "attachment") => ({
  "content-type": contentType,
  "content-disposition": contentDisposition(disposition, name),
  "content-security-policy": "default-src 'none'; sandbox",
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff"
})

const safe =
  /^(?:image\/(?:png|jpeg|gif|webp|avif)|audio\/(?:mpeg|ogg|wav|mp4|webm)|video\/(?:mp4|webm|ogg)|text\/plain)$/

/**
 * Checks current access before issuing a signed URL or streaming a preview or attachment. A file version never
 * changes, so its SHA-256 is its strong `ETag`, and a resumed download sends it back as `If-Range`. `byteRange`
 * decides between 200, 206 and 416.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const download = Effect.fn("Storage.download")(
  function*(
    access: Access,
    id: ObjectId,
    mode: "direct" | "preview" | "download",
    request: { readonly range?: string | undefined; readonly ifRange?: string | undefined } = {}
  ) {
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

    const etag = "\"" + row.sha256 + "\""
    const range = byteRange(request.range, bytes, { ifRange: request.ifRange, etag })
    if (range._tag === "Unsatisfiable") {
      return HttpServerResponse.empty({ status: 416, headers: { "content-range": "bytes */" + bytes } })
    }

    const inline = mode === "preview" && safe.test(mediaType)
    const span = range._tag === "Partial" ? range : undefined
    return HttpServerResponse.stream(yield* provider.read(location, key, span, bytes), {
      status: span ? 206 : 200,
      headers: {
        ...downloadHeaders(name, inline ? mediaType : "application/octet-stream", inline ? "inline" : "attachment"),
        "accept-ranges": "bytes",
        etag,
        "content-length": String(span ? span.end - span.start + 1 : bytes),
        ...(span ? { "content-range": "bytes " + span.start + "-" + span.end + "/" + bytes } : {})
      }
    })
  }
)
