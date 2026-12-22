/**
 * The panel's settings: how each API area answers, how the live stream behaves, what the passkey prompt does and
 * which session the simulated server sees. They persist per scenario next to the action log.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * How one API area answers. `slow` waits 2.5 seconds, `loading` never answers, `error` answers the endpoint's
 * declared `Unavailable`, `offline` rejects like a lost connection and `denied` answers 403 `Forbidden`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const NetworkMode = Schema.Literals(["normal", "slow", "loading", "error", "offline", "denied"])

/**
 * How one API area answers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NetworkMode = typeof NetworkMode.Type

/**
 * How the live stream behaves. `dropped` reconnects until it is connected again, `outdated` closes as a stale
 * release would and `signedOut` revokes the session.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveMode = Schema.Literals(["connected", "dropped", "outdated", "signedOut"])

/**
 * How the live stream behaves.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LiveMode = typeof LiveMode.Type

/**
 * What the passkey prompt does. `cancel` fails as a dismissed prompt (`NotAllowedError`), `unsupported` as a browser
 * without passkeys, `wrongDevice` as a passkey this device cannot use and `fails` as any other refusal.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PasskeyMode = Schema.Literals(["approve", "cancel", "unsupported", "wrongDevice", "fails"])

/**
 * What the passkey prompt does.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PasskeyMode = typeof PasskeyMode.Type

/**
 * Every panel setting. `network` holds only the areas that are not `normal`, keyed by API group. `session` is one of
 * the sessions the app's simulated server understands, such as `owner` or `signedOut`. `toggles` holds the app's own
 * switches, read by its server handlers.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Settings = Schema.Struct({
  network: Schema.Record(Schema.String, NetworkMode),
  live: LiveMode,
  passkeys: PasskeyMode,
  session: Schema.String,
  toggles: Schema.Record(Schema.String, Schema.String)
})

/**
 * Every panel setting.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Settings = typeof Settings.Type

/**
 * The settings of a fresh scenario, signed in as `session`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = (session: string): Settings => ({
  network: {},
  live: "connected",
  passkeys: "approve",
  session,
  toggles: {}
})

/**
 * How `area` answers under `settings`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const networkMode = (settings: Settings, area: string): NetworkMode => settings.network[area] ?? "normal"

/**
 * Put `area` into `mode`. `normal` removes the entry, so the saved settings name only the areas a reviewer changed.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const setNetwork = (settings: Settings, area: string, mode: NetworkMode): Settings => {
  const { [area]: _previous, ...rest } = settings.network

  return { ...settings, network: mode === "normal" ? rest : { ...rest, [area]: mode } }
}
