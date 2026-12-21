/// <reference lib="dom" />

/**
 * The SHA-256 digest an upload reservation names. The page and the upload digest worker run the same loop.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

/**
 * Hash a file in 1 MiB slices and return the lowercase hex digest. Fails with `UnknownError` when a slice cannot be
 * read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const digest = Effect.fnUntraced(function*(file: Blob) {
  const hash = sha256.create()
  const chunk = 1024 * 1024

  for (let start = 0; start < file.size; start += chunk) {
    const bytes = yield* Effect.tryPromise({
      try: () => file.slice(start, start + chunk).arrayBuffer(),
      catch: (cause) => new Cause.UnknownError(cause, "The file could not be read.")
    })
    hash.update(new Uint8Array(bytes))
  }

  return bytesToHex(hash.digest())
})
