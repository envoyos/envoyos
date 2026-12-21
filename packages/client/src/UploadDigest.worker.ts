/// <reference lib="dom" />

/**
 * Module worker that hashes one upload off the page. It answers the posted `Blob` with its hex digest, or `null` when
 * hashing fails, and the page then hashes inline.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"

import { digest } from "./UploadDigest.ts"

addEventListener("message", (event: MessageEvent<Blob>) => {
  // oxlint-disable-next-line no-restricted-properties -- A worker module is an entry point.
  Effect.runFork(
    digest(event.data).pipe(
      Effect.match({ onFailure: () => null, onSuccess: (hex) => hex }),
      Effect.flatMap((answer) => Effect.sync(() => postMessage(answer)))
    )
  )
})
