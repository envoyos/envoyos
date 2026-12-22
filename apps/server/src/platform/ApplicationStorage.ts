/**
 * The storage provider every server role uses, with uploads scanned by the configured processor.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { UploadScanner } from "@envoyos/storage/provider/ProductObjects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Layer } from "effect"

import { scan } from "../modules/processing/Files.ts"

/**
 * All server roles use this layer, including product background writers.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const applicationStorage = StorageProvider.layer.pipe(
  Layer.provide(Layer.effect(
    UploadScanner,
    Effect.gen(function*() {
      // The scanner runs inside storage calls, so it keeps the runtime's process and HTTP services.
      const services = yield* Effect.context<Effect.Services<ReturnType<typeof scan>>>()

      return (bytes) =>
        scan(bytes).pipe(
          Effect.provide(services),
          Effect.mapError((error) =>
            // A missing or disabled scanner never rejects a file as unsafe. It keeps the transfer pending.
            new ProviderError({
              reason: error.reason === "Unavailable" || error.reason === "Unconfigured" ? "Unavailable" : "Denied"
            })
          )
        )
    })
  ))
)
