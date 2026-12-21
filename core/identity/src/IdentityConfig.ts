/**
 * Identity settings: where the credential key ring comes from and how the first owner enrolls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Option } from "effect"

/**
 * The key ring source of `SECRETS_PROVIDER`:
 * - `vault` reads the ring from the HashiCorp Vault KV URL `VAULT_KV_URL` with `VAULT_TOKEN`.
 * - `kms` decrypts `KMS_RING` with the AWS KMS key `KMS_KEY_ID` in `KMS_REGION`.
 * - `database`, the default, reads the ring from `VAULT_FILE` when it is set. Otherwise a fixture process may use
 *   the development key `DEV_VAULT_KEY`.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const vaultConfig = Effect.gen(function*() {
  const provider = yield* Config.Literals(["database", "vault", "kms"], "SECRETS_PROVIDER").pipe(
    Config.withDefault("database")
  )

  if (provider === "vault") {
    return {
      provider,
      url: yield* Config.NonEmptyString("VAULT_KV_URL"),
      token: yield* Config.Redacted("VAULT_TOKEN")
    } as const
  }

  if (provider === "kms") {
    return {
      provider,
      keyId: yield* Config.NonEmptyString("KMS_KEY_ID"),
      region: yield* Config.NonEmptyString("KMS_REGION"),
      ring: yield* Config.Redacted("KMS_RING")
    } as const
  }

  const file = yield* Config.option(Config.String("VAULT_FILE"))
  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
  const fixtureKey = fixtures ? yield* Config.option(Config.Redacted("DEV_VAULT_KEY")) : Option.none()

  return {
    provider,
    file: Option.getOrUndefined(file),
    fixtureKey: Option.getOrUndefined(fixtureKey)
  } as const
})

/**
 * First-owner setup: `OWNER_SETUP_MODE` is `protected` by default, or `browser` for a time-limited browser
 * window. `role` is the process `ROLE`. A recovery process never reopens the browser window.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const ownerSetupConfig = Effect.gen(function*() {
  const mode = yield* Config.Literals(["browser", "protected"], "OWNER_SETUP_MODE").pipe(
    Config.withDefault("protected" as const)
  )
  const role = yield* Config.String("ROLE").pipe(Config.withDefault("all"))

  return { mode, role }
})
