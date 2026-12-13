/**
 * Private application objects with signed browser transfers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { Context, Effect } from "effect"

import { invalid, type ProviderError, send } from "./Errors.ts"
import type { Resolve } from "./Locations.ts"

/**
 * Require clean bytes before publishing a transfer or native object.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class UploadScanner
  extends Context.Service<UploadScanner, (bytes: Uint8Array) => Effect.Effect<void, ProviderError>>()(
    "@envoyos/storage/provider/UploadScanner"
  )
{}

/**
 * Bind object operations to a product prefix outside managed file transfers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const productObjects = (resolve: Resolve, location: string, app: string, scan?: UploadScanner["Service"]) => {
  const address = Effect.fnUntraced(function*(key: string) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(app) || !/^[\w./-]*$/.test(key) || key.startsWith("/") || key.includes("//") ||
      key.split("/").some((segment) => segment === ".." || segment === ".")
    ) return yield* invalid

    const { s3, bucket, prefix, signer } = yield* resolve(location, "")
    const root = prefix + "products/" + app + "/"

    return { s3, signer, root, input: { Bucket: bucket, Key: root + key } }
  })

  return {
    put: Effect.fn("Product.put")(function*(key: string, body: Uint8Array, contentType: string) {
      const { s3, input } = yield* address(key)
      if (scan) yield* scan(body)

      const command = new PutObjectCommand({ ...input, Body: body, ContentType: contentType })
      yield* send((abortSignal) => s3.send(command, { abortSignal }))
    }),
    get: Effect.fn("Product.get")(function*(key: string) {
      const { s3, input } = yield* address(key)
      const result = yield* send((abortSignal) => s3.send(new GetObjectCommand(input), { abortSignal }))
      const source = result.Body
      if (!source) return yield* invalid

      const body = yield* send(() => source.transformToByteArray())
      return { body, contentType: result.ContentType ?? "application/octet-stream" }
    }),
    head: Effect.fn("Product.head")(function*(key: string) {
      const { s3, input } = yield* address(key)
      const result = yield* send((abortSignal) => s3.send(new HeadObjectCommand(input), { abortSignal }))
      if (result.ContentLength === undefined) return yield* invalid

      return { bytes: result.ContentLength, contentType: result.ContentType ?? "application/octet-stream" }
    }),
    remove: Effect.fn("Product.remove")(function*(key: string) {
      const { s3, input } = yield* address(key)
      yield* send((abortSignal) => s3.send(new DeleteObjectCommand(input), { abortSignal }))
    }),
    list: Effect.fn("Product.list")(function*(prefix: string, pageSize = 1000) {
      const { s3, input, root } = yield* address(prefix)
      const items: Array<{ key: string; bytes: number }> = []
      let cursor: string | undefined

      do {
        const command = new ListObjectsV2Command({
          Bucket: input.Bucket,
          Prefix: input.Key,
          MaxKeys: pageSize,
          ContinuationToken: cursor
        })
        const page = yield* send((abortSignal) => s3.send(command, { abortSignal }))

        for (const entry of page.Contents ?? []) {
          if (!entry.Key?.startsWith(input.Key) || entry.Size === undefined) return yield* invalid
          items.push({ key: entry.Key.slice(root.length), bytes: entry.Size })
        }

        if (!page.IsTruncated) break
        if (!page.NextContinuationToken || page.NextContinuationToken === cursor) return yield* invalid
        cursor = page.NextContinuationToken
      } while (cursor)

      return items
    }),
    download: Effect.fn("Product.download")(function*(key: string, seconds: number) {
      const { signer, input } = yield* address(key)
      return yield* send(() => getSignedUrl(signer, new GetObjectCommand(input), { expiresIn: seconds }))
    }),
    upload: Effect.fn("Product.upload")(function*(key: string, contentType: string, seconds: number, bytes: number) {
      const { signer, input } = yield* address(key)
      const command = new PutObjectCommand({ ...input, ContentType: contentType, ContentLength: bytes })
      return yield* send(() =>
        getSignedUrl(signer, command, {
          expiresIn: seconds,
          signableHeaders: new Set(["content-type", "content-length"])
        })
      )
    })
  }
}
