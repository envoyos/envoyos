import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"

/**
 * Server settings, read once from the environment at startup.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AppConfig extends Context.Service<AppConfig, {
  readonly publicOrigin: string
  readonly auditIpSalt: Redacted.Redacted
  /** Per-user limits. */
  readonly limits: {
    readonly accountsPerUser: number
    /** What a user may keep in object storage: draft images and copies of their own posts' images. */
    readonly storageBytesPerUser: number
  }
  /** The server's models: the most they may spend for a user a month (settings can only lower it), and a day's default. */
  readonly ai: {
    readonly monthlyUsd: number
    readonly dailyUsd: number
  }
}>()("@envoyos/tide-server/AppConfig") {
  static readonly layer = (publicOrigin: string) =>
    Layer.effect(
      AppConfig,
      Effect.gen(function*() {
        return {
          publicOrigin,
          auditIpSalt: yield* Config.Redacted("ENVOYOS_TIDE_AUDIT_IP_SALT").pipe(
            Config.withDefault(Redacted.make(crypto.randomUUID()))
          ),
          limits: {
            accountsPerUser: yield* Config.Int("ENVOYOS_TIDE_LIMIT_ACCOUNTS_PER_USER").pipe(Config.withDefault(10)),
            storageBytesPerUser: yield* Config.Int("ENVOYOS_TIDE_LIMIT_STORAGE_BYTES_PER_USER").pipe(
              Config.withDefault(1024 * 1024 * 1024)
            )
          },
          ai: {
            monthlyUsd: yield* Config.Number("ENVOYOS_TIDE_AI_MONTHLY_USD").pipe(Config.withDefault(150)),
            dailyUsd: yield* Config.Number("ENVOYOS_TIDE_AI_DAILY_USD").pipe(Config.withDefault(8))
          }
        }
      })
    )
}
