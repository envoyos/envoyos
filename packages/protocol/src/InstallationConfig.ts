/**
 * Read the same public settings for the API and static edge at process startup.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Option } from "effect"

import { brandingKeys, resolveBranding } from "./Branding.ts"

/**
 * Resolve the public display identities. Fails with `BrandingError` when a setting does not validate.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const installationConfig = Effect.gen(function*() {
  const keys = [...brandingKeys(), "OS_ASSET_REVISION"]
  const values: Record<string, string> = {}
  for (const key of keys) {
    const value = yield* Config.option(Config.String(key))
    if (Option.isSome(value)) values[key] = value.value
  }
  values.OS_DOMAIN ??= yield* Config.String("DOMAIN").pipe(Config.withDefault("os.localhost"))
  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
  return yield* Effect.fromResult(resolveBranding(values, port === 443 ? "" : ":" + port))
})
