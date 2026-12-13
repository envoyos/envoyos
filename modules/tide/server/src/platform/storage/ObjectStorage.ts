import { Database } from "@envoyos/database/Database"
import { type ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { charge, NativeQuotaExceeded } from "@envoyos/storage/uploads/Native"
import { inventory } from "@envoyos/storage/uploads/Quota"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { fromString, toUUID } from "typeid-js"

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
  readonly quota: (
    userId: string
  ) => Effect.Effect<{ readonly stored: number; readonly reserved: number; readonly limit: number }>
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
  /** Reserve the declared length and sign only a temporary key, never the published object. */
  readonly signedUploadUrl: (
    key: string,
    contentType: string,
    seconds: number,
    bytes: number
  ) => Effect.Effect<string, StorageError>
  readonly confirmUpload: (key: string, object: StoredObject) => Effect.Effect<void, StorageError>
}>()("@envoyos/tide-server/ObjectStorage") {
  static readonly layer = Layer.effect(
    ObjectStorage,
    Effect.gen(function*() {
      const db = yield* Database
      const store = (yield* StorageProvider).product("tide")
      const failure = (operation: string) => (cause: ProviderError) => new StorageError({ operation, cause })
      const optional = <A>(operation: string, read: Effect.Effect<A, ProviderError>) =>
        read.pipe(
          Effect.map(Option.some),
          Effect.catch((cause) =>
            cause.reason === "Missing" ? Effect.succeed(Option.none<A>()) : Effect.fail(failure(operation)(cause))
          )
        )

      const account = <A>(
        key: string,
        next: { bytes: number; pending: boolean } | null,
        operation: string,
        effect: Effect.Effect<A, ProviderError>
      ) => {
        const owner = toUUID(fromString(key.split("/")[1], "user"))
        return charge(db, { app: "tide", owner, key: key.replace(/\.pending$/, "") }, next, effect).pipe(
          Effect.mapError((cause) =>
            new StorageError({ operation: cause instanceof NativeQuotaExceeded ? "quota" : operation, cause })
          )
        )
      }
      const remove = (key: string) =>
        account(
          key,
          null,
          "delete",
          key.includes("/screenshots/") || key.includes("/suggestions/")
            ? store.remove(key + ".pending").pipe(Effect.andThen(store.remove(key)))
            : store.remove(key)
        )
      return ObjectStorage.of({
        quota: (userId) =>
          db.transaction((tx) => inventory(tx, ["tide"], toUUID(fromString(userId, "user")))).pipe(
            Effect.map((lookup) => lookup("tide")),
            Effect.orDie
          ),
        put: (key, object) =>
          account(
            key,
            { bytes: object.body.byteLength, pending: key.endsWith(".pending") },
            "put",
            store.put(key, object.body, object.contentType)
          ),
        confirmUpload: (key, object) =>
          account(
            key,
            { bytes: object.body.byteLength, pending: false },
            "confirm",
            store.put(key, object.body, object.contentType).pipe(Effect.andThen(store.remove(key + ".pending")))
          ),
        get: (key) => optional("get", store.get(key)),
        head: (key) => optional("head", store.head(key)),
        delete: remove,
        list: (prefix, options) => store.list(prefix, options?.pageSize).pipe(Effect.mapError(failure("list"))),
        deletePrefix: Effect.fnUntraced(function*(prefix: string) {
          const objects = yield* store.list(prefix).pipe(Effect.mapError(failure("deletePrefix")))
          yield* Effect.forEach(objects, ({ key }) => remove(key), { concurrency: 4, discard: true })
          return objects.length
        }),
        signedDownloadUrl: (key, seconds) => store.download(key, seconds).pipe(Effect.mapError(failure("download"))),
        signedUploadUrl: (key, type, seconds, bytes) =>
          account(key, { bytes, pending: true }, "upload", store.upload(key + ".pending", type, seconds, bytes))
      })
    })
  )
}
