/**
 * Approved HTTPS destinations with address pinning for every outbound attempt.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect } from "effect"
import { lookup } from "node:dns"
import { request } from "node:https"
import { BlockList, isIP } from "node:net"

const reserved = new BlockList()

for (
  const [network, prefix] of [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.88.99.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 3]
  ] as const
) reserved.addSubnet(network, prefix)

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

const resolve = Effect.fnUntraced(function*(host: string) {
  return yield* Effect.callback<ReadonlyArray<string>>((resume) => {
    lookup(
      host,
      { all: true, family: 4 },
      (error, records) => resume(Effect.succeed(error ? [] : records.map((record) => record.address)))
    )
  })
})

/**
 * TLS checks the approved hostname while the socket connects to one validated IPv4 address.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const send = Effect.fn("Webhooks.send")(function*({ url, body, headers }: Dispatch) {
  const addresses = yield* resolve(url.hostname).pipe(Effect.timeout("2 seconds"), Effect.orElseSucceed(() => []))

  if (!addresses.length) return { failure: "DNS" } as const

  if (addresses.some((address) => reserved.check(address))) return { failure: "AddressRejected" } as const

  // Request bytes stay in the TLS buffer until the handshake completes.
  let connected = false

  return yield* Effect.callback<Response>((resume, signal) => {
    const outgoing = request({
      agent: false,
      hostname: addresses[0],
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
})
