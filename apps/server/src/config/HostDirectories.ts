/**
 * Directories the server shares with the host agent and the release controller.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option } from "effect"

const make = Effect.gen(function*() {
  const agent = yield* Config.option(Config.NonEmptyString("OS_AGENT_DIR"))
  const directory = yield* Config.option(Config.NonEmptyString("OS_CONTROL_DIR"))

  // Requests to the release controller are signed, so a control directory needs its key.
  const control = Option.isSome(directory)
    ? Option.some({ directory: directory.value, keyFile: yield* Config.NonEmptyString("CONTROL_KEY_FILE") })
    : Option.none()

  return { agent, control }
})

/**
 * The host agent's exchange directory (`OS_AGENT_DIR`) and the release control directory (`OS_CONTROL_DIR`) with
 * the file holding its request signing key (`CONTROL_KEY_FILE`). Each is `None` when the host does not run it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class HostDirectories extends Context.Service<HostDirectories, Effect.Success<typeof make>>()(
  "@envoyos/server/HostDirectories"
) {
  static readonly layer = Layer.effect(HostDirectories, make)
}
