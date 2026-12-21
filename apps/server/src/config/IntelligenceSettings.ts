/**
 * Operator switches for model calls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer } from "effect"

const make = Effect.gen(function*() {
  const paused = yield* Config.Boolean("AI_PAUSED").pipe(Config.withDefault(false))

  return { paused }
})

/**
 * `paused` (`AI_PAUSED`) reports intelligence as disabled to every installed application.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class IntelligenceSettings extends Context.Service<IntelligenceSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/IntelligenceSettings"
) {
  static readonly layer = Layer.effect(IntelligenceSettings, make)
}
