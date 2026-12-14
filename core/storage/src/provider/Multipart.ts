/**
 * Part signing, verification and completion for S3 uploads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
  UploadPartCommand
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { Effect } from "effect"

import { invalid, removed, send } from "./Errors.ts"
import type { Resolve } from "./Locations.ts"

type Receipt = { readonly number: number; readonly etag: string }

/**
 * Lifetime of a presigned request in seconds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const expiry = 300

/**
 * Download headers that force untrusted content to open as a binary attachment.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const attachment = { ContentDisposition: "attachment", ContentType: "application/octet-stream" }

/**
 * Creates multipart operations that resolve the destination for each request.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const multipart = (resolve: Resolve) => {
  const initiate = Effect.fnUntraced(function*(id: string, key: string, contentType?: string) {
    const { bucket, prefix, s3 } = yield* resolve(id, key)
    const command = new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: prefix + key,
      ...(contentType ? { ContentType: contentType } : attachment)
    })
    const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))

    if (!result.UploadId) return yield* invalid
    return result.UploadId
  })

  const signPart = Effect.fnUntraced(
    function*(id: string, key: string, uploadId: string, number: number, size: number) {
      const { bucket, prefix, signer } = yield* resolve(id, key)
      const command = new UploadPartCommand({
        Bucket: bucket,
        Key: prefix + key,
        UploadId: uploadId,
        PartNumber: number,
        ContentLength: size
      })

      return yield* send(() =>
        getSignedUrl(signer, command, { expiresIn: expiry, signableHeaders: new Set(["content-length"]) })
      )
    }
  )

  const parts = Effect.fnUntraced(function*(id: string, key: string, uploadId: string) {
    const { bucket, prefix, s3 } = yield* resolve(id, key)
    const receipts: Array<Receipt & { readonly size: number }> = []
    let marker: string | undefined

    do {
      const command = new ListPartsCommand({
        Bucket: bucket,
        Key: prefix + key,
        UploadId: uploadId,
        PartNumberMarker: marker
      })
      const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))

      for (const part of result.Parts ?? []) {
        if (!part.ETag || !part.PartNumber || part.Size === undefined) return yield* invalid

        receipts.push({ number: part.PartNumber, size: part.Size, etag: part.ETag })
      }

      if (result.IsTruncated && (!result.NextPartNumberMarker || result.NextPartNumberMarker === marker)) {
        return yield* invalid
      }

      marker = result.IsTruncated ? result.NextPartNumberMarker : undefined
    } while (marker)

    return receipts
  })

  const complete = Effect.fnUntraced(
    function*(id: string, key: string, uploadId: string, receipts: ReadonlyArray<Receipt>) {
      const { bucket, prefix, s3 } = yield* resolve(id, key)
      const command = new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: prefix + key,
        UploadId: uploadId,
        MultipartUpload: { Parts: receipts.map((part) => ({ PartNumber: part.number, ETag: part.etag })) }
      })

      yield* send((abortSignal) => s3.send(command, { abortSignal }))
    }
  )

  const abort = Effect.fnUntraced(function*(id: string, key: string, uploadId: string) {
    const { bucket, prefix, s3 } = yield* resolve(id, key)
    const command = new AbortMultipartUploadCommand({ Bucket: bucket, Key: prefix + key, UploadId: uploadId })

    yield* send((abortSignal) => s3.send(command, { abortSignal })).pipe(Effect.catch(removed))
  })

  const pending = Effect.fnUntraced(function*(id: string, path: string, cursor?: string) {
    const { bucket, prefix, s3 } = yield* resolve(id, path)
    const [keyMarker, uploadMarker] = cursor?.split("\0") ?? []
    const command = new ListMultipartUploadsCommand({
      Bucket: bucket,
      Prefix: prefix + path,
      KeyMarker: keyMarker,
      UploadIdMarker: uploadMarker
    })
    const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))
    const items: Array<{ key: string; uploadId: string; modified: number }> = []

    for (const entry of result.Uploads ?? []) {
      if (!entry.Key?.startsWith(prefix + path) || !entry.UploadId || !entry.Initiated) return yield* invalid

      items.push({ key: entry.Key.slice(prefix.length), uploadId: entry.UploadId, modified: entry.Initiated.getTime() })
    }

    if (!result.IsTruncated) return { items }
    if (!result.NextKeyMarker) return yield* invalid

    const next = result.NextKeyMarker + "\0" + (result.NextUploadIdMarker ?? "")

    if (next === cursor) return yield* invalid

    return { items, next }
  })

  return { initiate, signPart, parts, complete, abort, pending }
}
