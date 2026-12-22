/**
 * Read the bodies of remote responses within a byte limit: release feeds, DNS providers, routes and app origins.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Stream } from "effect"
import type { HttpClientResponse } from "effect/http"

/**
 * Read at most `max` bytes of a response body. A larger body stops the read, which cancels the transfer, and returns
 * `None`, so each caller reports an oversized response in its own terms.
 * @internal
 */
export const boundedBody = Effect.fnUntraced(function*(response: HttpClientResponse.HttpClientResponse, max: number) {
  const chunks: Array<Uint8Array> = []
  let size = 0

  yield* Stream.runForEachWhile(response.stream, (chunk) =>
    Effect.sync(() => {
      size += chunk.length
      if (size > max) return false

      chunks.push(chunk)
      return true
    }))

  return size > max ? Option.none() : Option.some(Buffer.concat(chunks))
})
