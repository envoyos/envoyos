/**
 * Read wallpaper and widget ZIPs off the page, with the same limits and failures as the synchronous readers. It is a
 * module of its own so that Node bundles, which use only the synchronous readers, never reference the worker.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Effect, Result } from "effect"

import { PackageError } from "./Wallpaper.ts"
import { checkWallpaper, maxBytes, maxEntries, readArchive } from "./WallpaperArchive.ts"
import { checkWidget, widgetBytes, widgetEntries } from "./WidgetArchive.ts"

/** @internal */
export interface ArchiveRequest {
  readonly bytes: Uint8Array
  readonly limit: number
  readonly entriesLimit: number
}

/** @internal */
export type ArchiveAnswer =
  | { readonly files: Record<string, Uint8Array> }
  | { readonly reason: PackageError["reason"]; readonly detail?: string }

const archiveWorker = () =>
  // Vite bundles the worker from this exact `new Worker(new URL(...))` form and resolves `.js` to the `.ts` source.
  // The compiled package finds `AsyncArchive.worker.js` beside this file.
  Effect.try({
    try: () => new Worker(new URL("./AsyncArchive.worker.js", import.meta.url), { type: "module" }),
    catch: (cause) => new Cause.UnknownError(cause, "The archive worker could not start.")
  })

/**
 * `readArchive` in a module worker. A module worker needs only `worker-src 'self'`; fflate's own async API starts
 * `blob:` workers, which Home's policy refuses. Without `Worker` (Node), or when the worker cannot start or crashes,
 * it reads inline.
 * @internal
 */
export function readArchiveAsync(
  bytes: Uint8Array,
  limit: number,
  entriesLimit: number
): Effect.Effect<Record<string, Uint8Array>, PackageError> {
  const inWorker = Effect.acquireUseRelease(
    archiveWorker(),
    (worker) =>
      Effect.callback<Result.Result<Record<string, Uint8Array>, PackageError>, Cause.UnknownError>((resume) => {
        const failed = (event: Event) =>
          resume(Effect.fail(new Cause.UnknownError(event, "The archive worker stopped.")))

        worker.onmessage = ({ data }: MessageEvent<ArchiveAnswer>) => {
          // Structured cloning drops the null prototype that keeps entry paths such as `constructor` plain keys.
          if ("files" in data) {
            return resume(Effect.succeed(Result.succeed(Object.assign(Object.create(null), data.files))))
          }

          resume(Effect.succeed(Result.fail(new PackageError(data))))
        }
        worker.onerror = failed
        worker.onmessageerror = failed
        worker.postMessage({ bytes, limit, entriesLimit } satisfies ArchiveRequest)
      }),
    (worker) => Effect.sync(() => worker.terminate())
  )

  return inWorker.pipe(
    Effect.catch(() => Effect.sync(() => readArchive(bytes, limit, entriesLimit))),
    Effect.flatMap(Effect.fromResult)
  )
}

/**
 * Read one wallpaper ZIP like `unpack` without blocking the page. Fails with the same `PackageError`.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackAsync(bytes: Uint8Array, name: string) {
  return readArchiveAsync(bytes, maxBytes, maxEntries).pipe(
    Effect.flatMap((files) => Effect.fromResult(checkWallpaper(files, name)))
  )
}

/**
 * Read one widget ZIP like `unpackWidget` without blocking the page. Fails with the same `PackageError`.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackWidgetAsync(bytes: Uint8Array, title: string) {
  return readArchiveAsync(bytes, widgetBytes, widgetEntries).pipe(
    Effect.flatMap((files) => Effect.fromResult(checkWidget(files, title)))
  )
}
