import { NodeServices } from "@effect/platform-node"
import { Config, ConfigProvider, Effect } from "effect"

const httpsPort = Config.Port("HTTPS_PORT").pipe(
  Config.withDefault(0)
)

const port = await Effect.gen(function*() {
  const override = yield* httpsPort
  if (override) return override

  const local = yield* ConfigProvider.fromDotEnv({ path: "../../.env.dev.local" })
  return (yield* Config.Port("PG_PORT").parse(local)) + 3
}).pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  Effect.runPromise
)

export const origins = {
  alpha: "https://alpha.os.localhost:" + port,
  beta: "https://beta.os.localhost:" + port,
  api: "https://api.os.localhost:" + port
}
