/**
 * Object operations and short-lived transfer URLs across configured storage locations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  UploadPartCommand
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { outside } from "@envoyos/database/Isolation"
import { Context, Effect, Exit, Layer, Option, Stream } from "effect"
import { createHash } from "node:crypto"
import { Readable } from "node:stream"

import { contentDisposition } from "../ContentDisposition.ts"
import { processingLimit } from "../Contract.ts"
import { StorageConfig } from "../StorageConfig.ts"
import { invalid, ProviderError, providerError, removed, send } from "./Errors.ts"
import { filesystemArchive } from "./FilesystemArchive.ts"
import { localFiles } from "./LocalFiles.ts"
import { locations, type Resolve } from "./Locations.ts"
import { attachment, expiry, multipart } from "./Multipart.ts"
import { productObjects, UploadScanner } from "./ProductObjects.ts"

/**
 * Exposes the failure type shared by storage adapters.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { ProviderError } from "./Errors.ts"

type Range = { readonly start: number; readonly end: number }

const make = Effect.gen(function*() {
  const config = yield* StorageConfig
  const { clients: entries, backupDirectory } = yield* locations
  // Unset, empty and `off` disable scanning. Any other value fails closed without a scanner service.
  const scanner = config.scanner
  const scan = scanner !== "" && scanner !== "off"
    ? Option.getOrElse(
      yield* Effect.serviceOption(UploadScanner),
      () => () => Effect.fail(new ProviderError({ reason: "Unavailable" }))
    )
    : undefined
  const archive = backupDirectory === undefined ? undefined : yield* filesystemArchive(backupDirectory)
  const live = entries.filter((entry) => entry.id !== "recovery")
  const root = config.directory
  const local = root ? yield* localFiles(root, config.apiOrigin) : undefined
  if (local && live.some((entry) => entry.id === "local")) return yield* invalid
  const primary = local ? "local" : live[0]?.id ?? "primary"

  const resolve: Resolve = (id, key) => {
    const entry = entries.find((value) => value.id === id)

    if (!entry) return Effect.fail(new ProviderError({ reason: "Unavailable" }))
    const productKey = key.startsWith("products/") && /^[\w./-]+$/.test(key) &&
      !key.split("/").some((segment) => segment === ".." || segment === ".")

    if ((!productKey && !/^[a-zA-Z0-9_/-]*$/.test(key)) || key.startsWith("/") || key.includes("//")) return invalid

    return Effect.succeed(entry)
  }

  const uploads = multipart(resolve)

  const put = Effect.fn("Storage.put")(function*(id: string, key: string, bytes: Uint8Array, contentType?: string) {
    if (local && id === "local") {
      yield* local.publish(key, Stream.succeed(bytes), contentType)
      return
    }

    if (archive && id === "recovery") {
      yield* archive.publish(key, Stream.succeed(bytes))
      return
    }

    const { s3, bucket, prefix } = yield* resolve(id, key)
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: prefix + key,
      Body: bytes,
      ...(id === "recovery" ? { IfNoneMatch: "*" } : {}),
      ...(contentType ? { ContentType: contentType } : attachment)
    })

    yield* send((abortSignal) => s3.send(command, { abortSignal }))
  }, outside("storage.put"))

  const head = Effect.fn("Storage.head")(function*(id: string, key: string) {
    if (local && id === "local") return yield* local.head(key)
    if (archive && id === "recovery") return yield* archive.head(key)

    const { s3, bucket, prefix } = yield* resolve(id, key)
    const command = new HeadObjectCommand({ Bucket: bucket, Key: prefix + key })
    const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))

    if (result.ContentLength === undefined) return yield* invalid
    return { size: result.ContentLength }
  }, outside("storage.head"))

  const body = Effect.fn("Storage.body")(function*(id: string, key: string, range?: Range) {
    const { s3, bucket, prefix } = yield* resolve(id, key)
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: prefix + key,
      Range: range ? "bytes=" + range.start + "-" + range.end : undefined
    })

    const result = yield* Effect.acquireRelease(
      send((abortSignal) => s3.send(command, { abortSignal })),
      ({ Body }) => Effect.sync(() => {
        if (Body instanceof Readable) Body.destroy()
      })
    )

    if (!(result.Body instanceof Readable)) return yield* invalid
    if (range && !result.ContentRange?.startsWith("bytes " + range.start + "-" + range.end + "/")) return yield* invalid

    return result.Body
  })

  const stream = (id: string, key: string, range?: Range) =>
    local && id === "local" ?
      local.read(key, range) :
      archive && id === "recovery" ?
      archive.read(key, range) :
      Stream.unwrap(
        body(id, key, range).pipe(
          Effect.map((source) => Stream.fromAsyncIterable<Uint8Array, ProviderError>(source, providerError))
        )
      )

  // A caller that already knows the size, such as a download of a recorded object, saves the provider round trip.
  const read = Effect.fn("Storage.read")(function*(id: string, key: string, range?: Range, known?: number) {
    const size = known ?? (yield* head(id, key)).size

    if (range && (range.start < 0 || range.end < range.start || range.end >= size)) return yield* invalid
    return stream(id, key, range)
  }, outside("storage.read"))

  const verify = Effect.fn("Storage.verify")(
    function*(id: string, key: string, upload?: { bytes: number; sha256: string }) {
      const chunks: Array<Uint8Array> = []
      const hash = createHash("sha256")
      let size = 0

      yield* Stream.runForEach(stream(id, key), (bytes) => Effect.sync(() => {
        size += bytes.byteLength
        hash.update(bytes)
        if (upload && scan && size <= processingLimit) chunks.push(bytes)
      }))

      const digest = { size, sha256: hash.digest("hex") }
      if (!upload || !scan || upload.bytes !== size || upload.sha256 !== digest.sha256) return digest

      // An empty file has nothing to scan. A file over the buffered limit cannot be scanned, which is not a verdict.
      if (!size) return { ...digest, scan: "clean" as const, body: new Uint8Array(0) }
      if (size > processingLimit) return { ...digest, scan: "unscannable" as const }

      const body = Buffer.concat(chunks)
      const verdict = yield* scan(body).pipe(
        Effect.as("clean" as const),
        Effect.catch((error) => error.reason === "Denied" ? Effect.succeed("infected" as const) : Effect.fail(error))
      )

      return { ...digest, scan: verdict, body }
    },
    outside("storage.verify")
  )

  // Returns the size and SHA-256 of the bytes streamed, so a caller checks the copy without reading it back. A copy
  // within one S3 location runs on the server, reads nothing and returns `undefined`.
  const copy = Effect.fn("Storage.copy")(
    function*(from: string, key: string, to: string, target: string, size: number, contentType?: string) {
      if (local && to === "local") return yield* local.publish(target, stream(from, key), contentType)
      if (archive && to === "recovery") return yield* archive.publish(target, stream(from, key))

      const { s3, bucket, prefix } = yield* resolve(to, target)
      const destination = { Bucket: bucket, Key: prefix + target }

      if (from === to && size <= 4 * 1024 ** 3) {
        yield* resolve(from, key)
        const command = new CopyObjectCommand({
          ...destination,
          CopySource: bucket + "/" + prefix + key,
          MetadataDirective: "REPLACE",
          ...(contentType ? { ContentType: contentType } : attachment)
        })

        yield* send((abortSignal) => s3.send(command, { abortSignal }))
        return undefined
      }

      if (size === 0) {
        yield* head(from, key)
        yield* put(to, target, new Uint8Array(), contentType)

        return { size: 0, sha256: createHash("sha256").digest("hex") }
      }

      // A location can use unrelated credentials. Ferry one bounded part at a time.
      const chunk = Math.max(8 * 1024 ** 2, Math.ceil(size / 10000))
      const hash = createHash("sha256")

      return yield* Effect.acquireUseRelease(
        uploads.initiate(to, target, contentType),
        Effect.fnUntraced(function*(uploadId) {
          const parts: Array<{ number: number; etag: string }> = []

          for (let start = 0; start < size; start += chunk) {
            const end = Math.min(start + chunk, size) - 1
            const bytes = Buffer.concat(yield* Stream.runCollect(stream(from, key, { start, end })))

            if (bytes.byteLength !== end - start + 1) return yield* invalid

            hash.update(bytes)

            const number = parts.length + 1
            const command = new UploadPartCommand({
              ...destination,
              UploadId: uploadId,
              PartNumber: number,
              Body: bytes
            })
            const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))

            if (!result.ETag) return yield* invalid
            parts.push({ number, etag: result.ETag })
          }

          yield* uploads.complete(to, target, uploadId, parts)

          return { size, sha256: hash.digest("hex") }
        }),
        (uploadId, exit) =>
          Exit.isSuccess(exit) ? Effect.void : uploads.abort(to, target, uploadId).pipe(
            Effect.catch((error) => Effect.logWarning("Storage copy abort failed", error.reason))
          )
      )
    },
    outside("storage.copy")
  )

  const remove = Effect.fn("Storage.remove")(function*(id: string, key: string) {
    if (local && id === "local") return yield* local.remove(key)
    if (archive && id === "recovery") return yield* archive.remove(key)
    const { s3, bucket, prefix } = yield* resolve(id, key)
    const command = new DeleteObjectCommand({ Bucket: bucket, Key: prefix + key })

    yield* send((abortSignal) => s3.send(command, { abortSignal })).pipe(Effect.catch(removed))
  }, outside("storage.remove"))

  const list = Effect.fn("Storage.list")(function*(id: string, path: string, cursor?: string) {
    if (local && id === "local") return yield* local.list(path)
    const { s3, bucket, prefix } = yield* resolve(id, path)
    const command = new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix + path, ContinuationToken: cursor })
    const result = yield* send((abortSignal) => s3.send(command, { abortSignal }))
    const items: Array<{ key: string; size: number; modified: number; etag?: string }> = []

    for (const entry of result.Contents ?? []) {
      if (!entry.Key?.startsWith(prefix + path) || entry.Size === undefined || !entry.LastModified) {
        return yield* invalid
      }

      items.push({
        key: entry.Key.slice(prefix.length),
        size: entry.Size,
        modified: entry.LastModified.getTime(),
        ...(entry.ETag ? { etag: entry.ETag } : {})
      })
    }

    if (!result.IsTruncated) return { items }
    if (!result.NextContinuationToken || result.NextContinuationToken === cursor) return yield* invalid

    return { items, next: result.NextContinuationToken }
  }, outside("storage.list"))

  const signWrite = Effect.fn("Storage.signWrite")(function*(id: string, key: string, size: number) {
    if (local && id === "local") return yield* local.sign(key, size)
    const { bucket, prefix, signer } = yield* resolve(id, key)
    const command = new PutObjectCommand({ Bucket: bucket, Key: prefix + key, ContentLength: size })

    return yield* send(() =>
      getSignedUrl(signer, command, { expiresIn: expiry, signableHeaders: new Set(["content-length"]) })
    )
  })

  const signRead = Effect.fnUntraced(function*(id: string, key: string, name: string) {
    if (local && id === "local") return yield* local.sign(key, name)
    const { bucket, prefix, signer } = yield* resolve(id, key)
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: prefix + key,
      ResponseContentDisposition: contentDisposition("attachment", name),
      ResponseContentType: "application/octet-stream"
    })

    return yield* send(() => getSignedUrl(signer, command, { expiresIn: expiry }))
  })

  return {
    product: (app: string) => local ? local.product(app, scan) : productObjects(resolve, primary, app, scan),
    primary,
    isolatedBucket: (id: string) => {
      if (archive && id === "recovery") return true

      const selected = entries.find((entry) => entry.id === id)

      return selected !== undefined &&
        !entries.some((entry) =>
          entry.id !== id && entry.endpoint === selected.endpoint && entry.bucket === selected.bucket
        )
    },
    local,
    locations: [...local ? ["local"] : [], ...live.map((entry) => entry.id)],
    origins: [...new Set([...local ? [local.origin] : [], ...live.map((entry) => entry.origin)])],
    put,
    head,
    read,
    verify,
    copy,
    remove,
    list,
    signWrite,
    signRead,
    initiate: (id: string, key: string, type?: string) =>
      (local && id === "local" ? local.initiate(key) : uploads.initiate(id, key, type)).pipe(
        outside("storage.initiate")
      ),
    signPart: (id: string, key: string, uploadId: string, number: number, size: number) =>
      local && id === "local"
        ? local.signPart(key, uploadId, number, size) :
        uploads.signPart(id, key, uploadId, number, size),
    parts: (id: string, key: string, uploadId: string) =>
      (local && id === "local" ? local.parts(key, uploadId) : uploads.parts(id, key, uploadId)).pipe(
        outside("storage.parts")
      ),
    complete: (id: string, key: string, uploadId: string, receipts: ReadonlyArray<{ number: number; etag: string }>) =>
      (local && id === "local"
        ? local.complete(key, uploadId, receipts) :
        uploads.complete(id, key, uploadId, receipts)).pipe(outside("storage.complete")),
    abort: (id: string, key: string, uploadId: string) =>
      (local && id === "local" ? local.abort(uploadId) : uploads.abort(id, key, uploadId)).pipe(
        outside("storage.abort")
      ),
    pending: (id: string, prefix: string, cursor?: string) =>
      local && id === "local"
        ? outside("storage.pending")(local.pending(prefix)) :
        outside("storage.pending")(uploads.pending(id, prefix, cursor))
  }
})

/**
 * Service that scopes object operations and presigned URLs to configured buckets and prefixes. Its layer also
 * provides the `StorageConfig` it read.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class StorageProvider extends Context.Service<StorageProvider, Effect.Success<typeof make>>()(
  "@envoyos/storage/provider/StorageProvider"
) {
  static readonly layer = Layer.effect(StorageProvider, make).pipe(Layer.provideMerge(StorageConfig.layer))
}
