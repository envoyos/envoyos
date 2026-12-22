/**
 * DNS pinning for outbound TLS to public IPv4 destinations.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { lookup } from "node:dns"
import { BlockList } from "node:net"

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
 * Resolves a host to one public IPv4 address. Fails with `DNS` when nothing resolves within two seconds and with
 * `AddressRejected` when any address is reserved.
 *
 * @internal
 */
export const publicAddress = Effect.fnUntraced(function*(host: string) {
  const addresses = yield* resolve(host).pipe(Effect.timeout("2 seconds"), Effect.orElseSucceed(() => []))
  if (!addresses.length) return { failure: "DNS" } as const
  if (addresses.some((address) => reserved.check(address))) return { failure: "AddressRejected" } as const
  return { address: addresses[0] }
})
