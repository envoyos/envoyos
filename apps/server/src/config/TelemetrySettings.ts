/**
 * Where the operator's telemetry is retained.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option } from "effect"

const make = Effect.gen(function*() {
  const hosted = Option.isSome(yield* Config.option(Config.String("AXIOM_DOMAIN")))

  return { hosted }
})

/**
 * `hosted` is true when telemetry goes to Axiom (`AXIOM_DOMAIN`), whose dataset settings own retention.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelemetrySettings extends Context.Service<TelemetrySettings, Effect.Success<typeof make>>()(
  "@envoyos/server/TelemetrySettings"
) {
  static readonly layer = Layer.effect(TelemetrySettings, make)
}
