/**
 * Read the same public settings for the API and static edge at process startup.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, ConfigProvider, Effect, Option } from "effect"

import { registeredProducts } from "./Application.ts"
import { brandingKeys, resolveBranding } from "./Branding.ts"

/**
 * Resolve the configured application selection and display identities.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const installationConfig = Effect.gen(function*() {
  const keys = [...brandingKeys(registeredProducts.map((p) => p.id)), "OS_ASSET_REVISION"]
  const values: Record<string, string> = {}
  for (const key of keys) {
    const value = yield* Config.option(Config.String(key))
    if (Option.isSome(value)) values[key] = value.value
  }
  values.OS_DOMAIN ??= yield* Config.String("DOMAIN").pipe(Config.withDefault("os.localhost"))
  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
  const disabled = yield* Config.String("DISABLED").pipe(Config.withDefault(""))
  const omitted = disabled.split(",").filter(Boolean)
  values.OS_APPS ??= registeredProducts.filter((p) => !omitted.includes(p.id)).map((p) => p.id).join(",")

  return yield* Effect.try(() => resolveBranding(values, registeredProducts, port === 443 ? "" : ":" + port))
})

/**
 * Preserve an explicitly empty application allowlist while retaining normal defaults for secrets.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function deploymentProvider() {
  const settings = ConfigProvider.fromEnv()
  const allowlist = ConfigProvider.fromEnv({ preserveEmptyStrings: true })
  return ConfigProvider.make((path) => (path.join("_") === "OS_APPS" ? allowlist : settings).load(path))
}
