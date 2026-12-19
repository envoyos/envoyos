/**
 * A dedicated read-only source or empty replacement bucket for a physical recovery rehearsal.
 * @stability unstable
 * @since 0.0.1
 */
import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3"
import { Config, Effect, FileSystem, Stream } from "effect"
import { createReadStream } from "node:fs"
import { Readable } from "node:stream"

import { fileError, invalid, providerError, send } from "./Errors.ts"
import { recoveryLocation } from "./Locations.ts"

/** @internal */
export const recoveryBucket = Effect.fnUntraced(function*(write: boolean) {
  const { s3, bucket } = yield* recoveryLocation(write)
  const archive = yield* Config.String("BACKUP_BUCKET").pipe(Config.withDefault(""))
  const live = yield* Config.String("STORAGE_BUCKET").pipe(Config.withDefault(""))
  const reader = yield* Config.String("BACKUP_OBJECT_BUCKET").pipe(Config.withDefault(""))

  if (bucket === archive || (write ? bucket === live || bucket === reader : live && bucket !== live)) {
    return yield* invalid
  }

  const list = Effect.fnUntraced(function*(prefix: string) {
    const items: Array<{ key: string; bytes: number; etag: string }> = []
    let cursor: string | undefined
    do {
      const command = new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: cursor })
      const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))

      for (const entry of result.Contents ?? []) {
        if (!entry.Key?.startsWith(prefix) || entry.Size === undefined || !entry.ETag) return yield* invalid
        items.push({ key: entry.Key, bytes: entry.Size, etag: entry.ETag })
      }
      if (!result.IsTruncated) break
      if (!result.NextContinuationToken || result.NextContinuationToken === cursor) return yield* invalid
      cursor = result.NextContinuationToken
    } while (cursor)

    return items
  })

  const fetch = Effect.fnUntraced(function*(key: string, bytes: number, etag?: string) {
    const command = new GetObjectCommand({ Bucket: bucket, Key: key, IfMatch: etag })
    const response = yield* Effect.acquireRelease(
      send((abortSignal) => s3.send(command, { abortSignal })),
      ({ Body }) =>
        Effect.sync(() => {
          if (Body instanceof Readable) Body.destroy()
        })
    )
    if (!(response.Body instanceof Readable) || response.ContentLength !== bytes) return yield* invalid

    return {
      type: response.ContentType ?? "application/octet-stream",
      body: Stream.fromAsyncIterable<Uint8Array, ReturnType<typeof providerError>>(response.Body, providerError)
    }
  })

  const put = Effect.fnUntraced(function*(key: string, path: string, type: string) {
    if (!write || !key.startsWith("primary/")) return yield* invalid
    const fs = yield* FileSystem.FileSystem
    const length = Number((yield* fs.stat(path).pipe(Effect.mapError(fileError))).size)
    const stream = yield* Effect.acquireRelease(
      Effect.sync(() => createReadStream(path)),
      (body) =>
        Effect.sync(() => {
          body.destroy()
        })
    )
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentLength: length,
      Body: stream,
      ContentType: type,
      IfNoneMatch: "*"
    })
    yield* send((abortSignal) => s3.send(command, { abortSignal }))
  }, Effect.scoped)

  return { list, fetch, put }
})
