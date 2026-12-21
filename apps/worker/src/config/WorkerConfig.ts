/**
 * Settings of a paired worker machine.
 *
 * @stability unstable
 * @since 0.1.0
 */
import { Config, Context, Effect, Layer, Schema } from "effect"

const hostname = Schema.String.check(Schema.isPattern(/^[a-z0-9.-]+$/))

const make = Effect.gen(function*() {
  const domain = yield* Config.schema(hostname, "OS_DOMAIN").pipe(
    Config.orElse(() => Config.schema(hostname, "DOMAIN"))
  )
  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
  const home = yield* Config.Literals(["", "home"], "OS_HOME_SUBDOMAIN").pipe(Config.withDefault(""))
  const file = yield* Config.NonEmptyString("WORKER_FILE")
  const capacity = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8 })),
    "WORKER_CAPACITY"
  ).pipe(Config.withDefault(1))

  return { domain, port, home, file, capacity }
})

/**
 * The installation's domain (`OS_DOMAIN`, else `DOMAIN`), its HTTPS port and optional home subdomain, the credential
 * file (`WORKER_FILE`) and the number of attempts run at once (`WORKER_CAPACITY`, 1 to 8).
 *
 * @stability unstable
 * @category services
 * @since 0.1.0
 */
export class WorkerConfig extends Context.Service<WorkerConfig, Effect.Success<typeof make>>()(
  "@envoyos/worker/WorkerConfig"
) {
  static readonly layer = Layer.effect(WorkerConfig, make)
}
