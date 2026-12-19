/**
 * Settings for the disposable perf harness, read once at each script's entry point.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Random, Schema } from "effect"

/**
 * Perf harness settings. `dir` holds the fixture credentials, run manifests and samples for one project.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Settings {
  readonly project: string
  readonly dir: string
  /** Minimum spacing between round starts, in milliseconds. */
  readonly interval: number
  readonly restart: boolean
  /** Seed for scenario order and bootstrap intervals. Recorded in each run manifest. */
  readonly seed: number
}

/**
 * Reads `PERF_PROJECT`, `PERF_DIR`, `PERF_INTERVAL`, `PERF_RESTART` and `PERF_SEED`. Fails with `ConfigError` when
 * the project is not `eosperf` followed by digits, because the name reaches Docker and shell commands.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const loadSettings = Effect.gen(function*() {
  const project = yield* Config.schema(Schema.String.check(Schema.isPattern(/^eosperf[0-9]+$/)), "PERF_PROJECT")
  const dir = yield* Config.NonEmptyString("PERF_DIR").pipe(Config.withDefault("research/scratchpad/perf/" + project))
  const interval = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 60000 })),
    "PERF_INTERVAL"
  )
    .pipe(Config.withDefault(0))
  const restart = yield* Config.Boolean("PERF_RESTART").pipe(Config.withDefault(false))
  const seed = yield* Config.Int("PERF_SEED").pipe(Config.withDefault(yield* Random.nextIntBetween(0, 2 ** 31 - 1)))

  return { project, dir, interval, restart, seed } satisfies Settings
})
