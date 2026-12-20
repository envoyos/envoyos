/**
 * Approved HTTPS destinations with address pinning for every outbound attempt.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { Config, Effect } from "effect"
import { request } from "node:https"
import { isIP } from "node:net"

import { publicAddress } from "../PublicAddress.ts"

/**
 * Only exact HTTPS URLs authorized by deployment configuration are eligible.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const destination = Effect.fnUntraced(function*(input: string) {
  const configured = yield* Config.String("WEBHOOK_DESTINATIONS").pipe(Config.withDefault(""))
  const url = URL.parse(input)

  if (
    !url || !configured.split(",").map((entry) => entry.trim()).includes(input) || url.protocol !== "https:" ||
    url.username || url.password || url.search || url.hash || url.hostname.startsWith("[") || isIP(url.hostname) ||
    !url.hostname.includes(".")
  ) return

  return url
})

/**
 * Outbound requests carry a stable delivery identity, a timestamp and a v1 signature.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Dispatch {
  readonly url: URL
  readonly body: Buffer
  readonly headers: Readonly<Record<string, string>>
}

/**
 * Transport errors after bytes may have left the server require reconciliation. `Connect` means the TLS
 * session never opened, so the receiver cannot have seen the request.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Response = { status: number; retryAfter: string | undefined } | {
  failure: "AddressRejected" | "DNS" | "Connect" | "Uncertain" | "ResponseTooLarge"
}

/**
 * TLS checks the approved hostname while the socket connects to one validated IPv4 address.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const send = Effect.fn("Webhooks.send")(function*({ url, body, headers }: Dispatch) {
  const resolved = yield* publicAddress(url.hostname)
  if (resolved.failure) return { failure: resolved.failure }

  // Request bytes stay in the TLS buffer until the handshake completes.
  let connected = false

  return yield* Effect.callback<Response>((resume, signal) => {
    const outgoing = request({
      agent: false,
      hostname: resolved.address,
      port: url.port || 443,
      servername: url.hostname,
      method: "POST",
      path: url.pathname,
      signal,
      headers: { ...headers, host: url.host, "content-type": "application/json", "content-length": body.length }
    }, (response) => {
      let bytes = 0

      response.on("error", () => resume(Effect.succeed({ failure: "Uncertain" })))
      response.on("data", (chunk: Buffer) => {
        bytes += chunk.byteLength

        if (bytes > 16384) {
          resume(Effect.succeed({ failure: "ResponseTooLarge" }))
          response.destroy()
        }
      })
      response.on(
        "end",
        () => resume(Effect.succeed({ status: response.statusCode ?? 0, retryAfter: response.headers["retry-after"] }))
      )
    })

    outgoing.on("socket", (socket) => {
      socket.once("secureConnect", () => {
        connected = true
      })
    })
    outgoing.on("error", () => resume(Effect.succeed({ failure: connected ? "Uncertain" : "Connect" })))
    outgoing.end(body)

    return Effect.sync(() => {
      outgoing.destroy()
    })
  }).pipe(
    Effect.timeout("8 seconds"),
    Effect.orElseSucceed(() => ({ failure: connected ? "Uncertain" : "Connect" } as const))
  )
}, outside("webhooks.send"))
