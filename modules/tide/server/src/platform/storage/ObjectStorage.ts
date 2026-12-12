import { type ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Context, Effect, Layer, Option, Schema } from "effect"

/**
 * A request to the store failed: unreachable, refused, or an answer other than the one expected.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class StorageError extends Schema.TaggedError<StorageError>("@envoyos/tide-server/ObjectStorage/StorageError")(
  "StorageError",
  { operation: Schema.String, cause: Schema.Defect() }
) {}

/**
 * An object: its bytes and their media type.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StoredObject {
  readonly body: Uint8Array
  readonly contentType: string
}

/**
 * What the store says about an object without reading it: its size and media type.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ObjectHead {
  readonly bytes: number
  readonly contentType: string
}

/**
 * An object in a listing: its key and size in bytes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ListedObject {
  readonly key: string
  readonly bytes: number
}

/**
 * The object store, by key (`users/<userId>/suggestions/<suggestionId>/<mediaId>.png`).
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ObjectStorage extends Context.Service<ObjectStorage, {
  readonly put: (key: string, object: StoredObject) => Effect.Effect<void, StorageError>
  /** The object at `key`, or none. */
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredObject>, StorageError>
  /** The size and media type of the object at `key`, or none: to confirm an upload made through a signed URL. */
  readonly head: (key: string) => Effect.Effect<Option.Option<ObjectHead>, StorageError>
  /** Deletes the object at `key`; deleting one that isn't there succeeds. */
  readonly delete: (key: string) => Effect.Effect<void, StorageError>
  /**
   * Every object whose key starts with `prefix`, in key order, read `pageSize` keys at a time (1,000, S3's most, by
   * default).
   */
  readonly list: (
    prefix: string,
    options?: { readonly pageSize?: number | undefined }
  ) => Effect.Effect<ReadonlyArray<ListedObject>, StorageError>
  /** Deletes every object whose key starts with `prefix` (a user's `users/<userId>/`); returns how many. */
  readonly deletePrefix: (prefix: string) => Effect.Effect<number, StorageError>
  /** A URL anyone holding it may download the object from, for `seconds`. */
  readonly signedDownloadUrl: (key: string, seconds: number) => Effect.Effect<string, StorageError>
  /**
   * A URL anyone holding it may upload an object of `contentType` to `key` with, for `seconds`. The URL is signed with
   * the `content-type`, which R2 holds the upload to (SeaweedFS doesn't); whoever confirms the upload checks it again
   * with `head`.
   */
  readonly signedUploadUrl: (key: string, contentType: string, seconds: number) => Effect.Effect<string, StorageError>
}>()("@envoyos/tide-server/ObjectStorage") {
  static readonly layer = Layer.effect(
    ObjectStorage,
    Effect.gen(function*() {
      const store = (yield* StorageProvider).product("tide")
      const failure = (operation: string) => (cause: ProviderError) => new StorageError({ operation, cause })
      const optional = <A>(operation: string, read: Effect.Effect<A, ProviderError>) =>
        read.pipe(
          Effect.map(Option.some),
          Effect.catch((cause) =>
            cause.reason === "Missing" ? Effect.succeed(Option.none<A>()) : Effect.fail(failure(operation)(cause))
          )
        )

      return ObjectStorage.of({
        put: (key, object) => store.put(key, object.body, object.contentType).pipe(Effect.mapError(failure("put"))),
        get: (key) => optional("get", store.get(key)),
        head: (key) => optional("head", store.head(key)),
        delete: (key) => store.remove(key).pipe(Effect.mapError(failure("delete"))),
        list: (prefix, options) => store.list(prefix, options?.pageSize).pipe(Effect.mapError(failure("list"))),
        deletePrefix: Effect.fnUntraced(function*(prefix: string) {
          const objects = yield* store.list(prefix)
          yield* Effect.forEach(objects, ({ key }) => store.remove(key), { concurrency: 4, discard: true })
          return objects.length
        }, Effect.mapError(failure("deletePrefix"))),
        signedDownloadUrl: (key, seconds) => store.download(key, seconds).pipe(Effect.mapError(failure("download"))),
        signedUploadUrl: (key, type, seconds) =>
          store.upload(key, type, seconds).pipe(Effect.mapError(failure("upload")))
      })
    })
  )
}
