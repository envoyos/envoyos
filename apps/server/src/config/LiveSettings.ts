/**
 * The broker that fans live updates out across server instances.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, type Redacted } from "effect"

type Transport =
  | { readonly mode: "in-process" | "valkey" }
  | { readonly mode: "nats"; readonly url: Redacted.Redacted<string> }

const make = Effect.gen(function*() {
  const provider = yield* Config.option(Config.Literals(["in-process", "valkey", "nats"], "REALTIME_PROVIDER"))
  if (Option.isNone(provider)) return { transport: Option.none<Transport>() }

  const mode = provider.value
  const transport: Transport = mode === "nats" ? { mode, url: yield* Config.Redacted("NATS_URL") } : { mode }

  return { transport: Option.some(transport) }
})

/**
 * The selected live update transport, or `None` for the cache profile's default. NATS needs `NATS_URL`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class LiveSettings extends Context.Service<LiveSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/LiveSettings"
) {
  static readonly layer = Layer.effect(LiveSettings, make)
}
