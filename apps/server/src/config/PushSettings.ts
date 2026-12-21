/**
 * The web push identity the server hands to browsers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer } from "effect"

const make = Effect.gen(function*() {
  const publicKey = yield* Config.option(Config.NonEmptyString("VAPID_PUBLIC_KEY"))

  return { publicKey }
})

/**
 * The VAPID public key (`VAPID_PUBLIC_KEY`) browsers subscribe with, or `None` when web push is off.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class PushSettings extends Context.Service<PushSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/PushSettings"
) {
  static readonly layer = Layer.effect(PushSettings, make)
}
