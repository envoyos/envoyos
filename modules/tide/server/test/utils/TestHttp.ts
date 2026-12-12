// The network at tide's edge, in process: X's image servers answering with a recorded image, so tests never fetch.
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"

/** A 1×1 PNG: the bytes X's image server answers with in tests. */
export const IMAGE = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
))

/** URLs X answers 404 for: a post's image that was deleted. */
export const GONE = "https://pbs.twimg.com/media/gone.jpg"

/** X's image servers (`pbs.twimg.com`): the recorded image for any URL but `GONE`; anything else is a defect. */
export const TestHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) => {
    const url = new URL(request.url)
    if (url.host !== "pbs.twimg.com") return Effect.die(new Error(`TestHttp: no network in tests (${request.url})`))
    const gone = `${url.origin}${url.pathname}` === GONE
    return Effect.succeed(HttpClientResponse.fromWeb(
      request,
      gone ? new Response("", { status: 404 }) : new Response(IMAGE, { headers: { "content-type": "image/png" } })
    ))
  })
)
