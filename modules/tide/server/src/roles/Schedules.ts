import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/** @internal */
export const schedulesEnabled = Config.Boolean("ENVOYOS_TIDE_SCHEDULES_ENABLED").pipe(Config.withDefault(true))

/**
 * `layer`, unless `ENVOYOS_TIDE_SCHEDULES_ENABLED` is `false`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const whenScheduled = <E, R>(layer: Layer.Layer<never, E, R>): Layer.Layer<never, E | Config.ConfigError, R> =>
  Layer.unwrap(Effect.gen(function*() {
    const enabled = yield* schedulesEnabled
    return enabled ? layer : Layer.empty
  }))
