/**
 * Local private file storage with atomic publication and bounded signed transfers.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { derivedKey } from "@envoyos/identity/Vault"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Clock, Effect, FileSystem, Option, type PlatformError, Redacted, Schema, Stream } from "effect"
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto"
import { dirname, isAbsolute, join } from "node:path"

import { syncDirectory, writeSynced } from "./DurableFiles.ts"
import { invalid, ProviderError } from "./Errors.ts"
import { expiry } from "./Multipart.ts"
import type { UploadScanner } from "./ProductObjects.ts"

const failure = (error: PlatformError.PlatformError) =>
  new ProviderError({ reason: error.reason._tag === "NotFound" ? "Missing" : "Unavailable" })

const grant = Schema.Union([
  Schema.Struct({ method: Schema.Literal("GET"), key: Schema.String, name: Schema.String, expires: Schema.Int }),
  Schema.Struct({ method: Schema.Literal("PUT"), key: Schema.String, size: Schema.Int, expires: Schema.Int })
])
const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(grant))

/**
 * Checks that a key is a safe relative path inside the local file root. Product keys may also contain dots.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const localFileKey = (key: string) =>
  /^[\w-]+(?:\/[\w-]+)*$/.test(key) ||
  key.startsWith("products/") && /^[\w./-]+$/.test(key) &&
    !key.split("/").some((segment) => segment === ".." || segment === "." || !segment)

const directory = Schema.is(Uuid)

/**
 * Opens the local file location under the absolute `root` and signs its read and write grants for `origin`. Fails
 * `Invalid` for a relative root or the filesystem root.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const localFiles = Effect.fnUntraced(function*(root: string, origin: string) {
  const fs = yield* FileSystem.FileSystem
  if (!isAbsolute(root) || root === "/") return yield* invalid
  const files = join(root, "objects")
  const parts = join(root, "parts")
  for (const path of [files, parts]) {
    yield* fs.makeDirectory(path, { recursive: true, mode: path === files ? 0o750 : 0o700 }).pipe(
      Effect.mapError(failure)
    )
  }
  // Every role derives the same grant key from the vault, so a grant signed by one role verifies in another.
  // Without a vault, grants are signed with a per-process key and expire on restart.
  const derived = yield* derivedKey("envoyos/storage/local-grant/v1").pipe(
    Effect.mapError((error) => error._tag === "PlatformError" ? failure(error) : error)
  )
  const secret = Option.match(derived, { onNone: () => randomBytes(32), onSome: Redacted.value })
  const sign = Effect.fnUntraced(function*(key: string, value: number | string, seconds = expiry) {
    if (!localFileKey(key)) return yield* invalid
    const expires = (yield* Clock.currentTimeMillis) + Math.min(expiry, seconds) * 1000
    const payload = typeof value === "number"
      ? { key, method: "PUT", size: value, expires }
      : { key, method: "GET", name: value.slice(0, 150), expires }
    const iv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", secret, iv)
    const bytes = Buffer.concat([iv, cipher.update(JSON.stringify(payload)), cipher.final(), cipher.getAuthTag()])
    return origin + "/public/files?grant=" + bytes.toString("base64url")
  })
  const authorize = Effect.fnUntraced(function*(token: string, method: string) {
    if (token.length > 2048) return yield* invalid
    const raw = yield* Effect.try({
      try: () => {
        const bytes = Buffer.from(token, "base64url")
        const cipher = createDecipheriv("aes-256-gcm", secret, bytes.subarray(0, 12))
        cipher.setAuthTag(bytes.subarray(-16))
        return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString()
      },
      catch: () => new ProviderError({ reason: "Denied" })
    })
    const parsed = yield* decode(raw).pipe(Effect.orElseSucceed(() => undefined))
    if (!parsed || parsed.method !== method || parsed.expires <= (yield* Clock.currentTimeMillis)) return yield* invalid
    return parsed
  })
  const isPart = (key: string) => /^parts\/[0-9a-f-]{36}\/\d+$/.test(key)
  const path = (key: string) => isPart(key) ? join(root, key) : join(files, key)
  const metadata = (key: string) => join(root, "mime-" + sha256Hex(key))
  const publish = Effect.fnUntraced(
    function*(key: string, body: Stream.Stream<Uint8Array, ProviderError>, contentType?: string) {
      if (!localFileKey(key)) return yield* invalid
      const target = path(key)
      if (!isPart(key)) {
        yield* fs.makeDirectory(dirname(target), { recursive: true, mode: 0o750 }).pipe(Effect.mapError(failure))
      }
      const temp = join(yield* fs.makeTempDirectoryScoped({ directory: root }).pipe(Effect.mapError(failure)), "upload")
      const written = yield* writeSynced(fs, temp, body, 0o640).pipe(
        Effect.mapError((error) => error instanceof ProviderError ? error : failure(error))
      )
      if (key.startsWith("products/")) {
        const type = new TextEncoder().encode(contentType ?? "application/octet-stream")
        yield* writeSynced(fs, metadata(key), Stream.succeed(type), 0o640).pipe(Effect.mapError(failure))
        yield* syncDirectory(fs, root).pipe(Effect.mapError(failure))
      }
      yield* fs.rename(temp, target).pipe(Effect.mapError(failure))
      yield* syncDirectory(fs, dirname(target)).pipe(Effect.mapError(failure))

      return written
    },
    Effect.scoped
  )
  const head = (key: string) =>
    localFileKey(key) ?
      fs.stat(path(key)).pipe(Effect.map((info) => ({ size: Number(info.size) })), Effect.mapError(failure)) :
      invalid
  const read = (key: string, range?: { readonly start: number; readonly end: number }) =>
    localFileKey(key)
      ? fs.stream(path(key), range ? { offset: range.start, bytesToRead: range.end - range.start + 1 } : {}).pipe(
        Stream.mapError(failure)
      ) :
      Stream.fromEffect(invalid)
  const remove = (key: string) =>
    localFileKey(key)
      ? fs.remove(path(key), { force: true }).pipe(Effect.mapError(failure)) :
      invalid

  const list = Effect.fnUntraced(function*(prefix: string) {
    if (prefix && !localFileKey(prefix.replace(/\/$/, ""))) return yield* invalid
    const base = prefix.endsWith("/") ? prefix : ""
    const items: Array<{ key: string; size: number; modified: number; etag?: string }> = []
    const entries = yield* fs.readDirectory(join(files, base), { recursive: true }).pipe(
      Effect.mapError(failure),
      Effect.catch((error) => error.reason === "Missing" ? Effect.succeed([]) : Effect.fail(error))
    )
    for (const entry of entries.sort()) {
      const key = base + entry
      if (!key.startsWith(prefix) || !localFileKey(key)) continue
      const info = yield* fs.stat(join(files, key)).pipe(Effect.mapError(failure))
      if (info.type === "File") {
        items.push({
          key,
          size: Number(info.size),
          modified: Option.getOrThrow(info.mtime).getTime(),
          etag: String(Option.getOrUndefined(info.ino) ?? 0)
        })
      }
    }
    return { items, next: undefined }
  })
  const initiate = Effect.fnUntraced(function*(key: string) {
    if (!localFileKey(key)) return yield* invalid
    const id = randomUUID()
    yield* fs.makeDirectory(join(parts, id), { mode: 0o700 }).pipe(Effect.mapError(failure))
    yield* fs.writeFileString(join(parts, id, "key"), key).pipe(Effect.mapError(failure))
    return id
  })
  const check = Effect.fnUntraced(function*(key: string, id: string) {
    if (!directory(id) || (yield* fs.readFileString(join(parts, id, "key")).pipe(Effect.mapError(failure))) !== key) {
      return yield* invalid
    }
  })
  const part = (id: string, number: number) => "parts/" + id + "/" + number
  const abort = (id: string) =>
    directory(id)
      ? fs.remove(join(parts, id), { force: true, recursive: true }).pipe(Effect.mapError(failure)) :
      invalid
  return {
    origin,
    authorize,
    sign,
    publish,
    head,
    read,
    remove,
    list,
    initiate,
    abort,
    product: (app: string, scan?: UploadScanner["Service"]) => {
      const root = "products/" + app + "/"
      const allowed = /^[a-z][a-z0-9-]*$/.test(app)
      const address = (key: string) => allowed && localFileKey(root + key) ? Effect.succeed(root + key) : invalid
      const describe = Effect.fnUntraced(function*(key: string) {
        const path = yield* address(key)
        const { size } = yield* head(path)
        const contentType = yield* fs.readFileString(metadata(path)).pipe(Effect.mapError(failure))
        return { bytes: size, contentType }
      })
      return {
        head: describe,
        get: Effect.fnUntraced(function*(key: string) {
          const { contentType } = yield* describe(key)
          const body = Buffer.concat(yield* Stream.runCollect(read(root + key)))
          return { contentType, body }
        }),
        put: Effect.fnUntraced(function*(key: string, body: Uint8Array, contentType: string) {
          const path = yield* address(key)
          if (scan) yield* scan(body)
          yield* publish(path, Stream.succeed(body), contentType)
        }),
        remove: Effect.fnUntraced(function*(key: string) {
          const path = yield* address(key)
          yield* remove(path)
          yield* fs.remove(metadata(path), { force: true }).pipe(Effect.mapError(failure))
        }),
        list: Effect.fnUntraced(function*(prefix: string) {
          if (!allowed) return yield* invalid
          const { items } = yield* list(root + prefix)
          return items.map(({ key, size }) => ({ key: key.slice(root.length), bytes: size }))
        }),
        download: Effect.fnUntraced(function*(key: string, seconds: number) {
          return yield* sign(yield* address(key), "download", seconds)
        })
      }
    },
    signPart: Effect.fnUntraced(function*(key: string, id: string, number: number, size: number) {
      yield* check(key, id)
      return yield* sign(part(id, number), size)
    }),
    parts: Effect.fnUntraced(function*(key: string, id: string) {
      yield* check(key, id)
      const entries = yield* fs.readDirectory(join(parts, id)).pipe(Effect.mapError(failure))
      return yield* Effect.forEach(
        entries.filter((name) => /^\d+$/.test(name)),
        (name) =>
          head(part(id, Number(name))).pipe(Effect.map(({ size }) => ({ number: Number(name), etag: name, size })))
      )
    }),
    complete: Effect.fnUntraced(function*(key: string, id: string, receipts: ReadonlyArray<{ number: number }>) {
      yield* check(key, id)
      yield* publish(key, Stream.fromIterable(receipts).pipe(Stream.flatMap(({ number }) => read(part(id, number)))))
      yield* abort(id)
    }),
    pending: Effect.fnUntraced(function*(prefix: string) {
      const items: Array<{ key: string; uploadId: string; modified: number }> = []
      const entries = yield* fs.readDirectory(parts).pipe(Effect.mapError(failure))
      for (const uploadId of entries.filter(directory)) {
        const file = join(parts, uploadId, "key")
        const key = yield* fs.readFileString(file).pipe(Effect.mapError(failure))
        if (!key.startsWith(prefix)) continue
        const info = yield* fs.stat(file).pipe(Effect.mapError(failure))
        items.push({ key, uploadId, modified: Option.getOrThrow(info.mtime).getTime() })
      }
      return { items, next: undefined }
    })
  }
})
