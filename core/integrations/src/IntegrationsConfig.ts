/**
 * Integration settings, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Environment, OAuthProvider } from "@envoyos/protocol/Integrations"
import { ApiConsent } from "@envoyos/protocol/OpenApiOAuth"
import { Config, Context, Effect, Layer, Option, Redacted, Schema } from "effect"

const optional = <A>(config: Config.Config<A>) => Config.option(config).pipe(Config.map(Option.getOrUndefined))

const list = (name: string) =>
  Config.String(name).pipe(
    Config.withDefault(""),
    Config.map((value) => value.split(",").map((entry) => entry.trim()).filter(Boolean))
  )

/**
 * `ENVIRONMENT`, the deployment that owns bindings and credentials. Requests cannot override it. Queries read it
 * inside transactions, so it is a `Config` and not a field of `IntegrationsConfig`.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const deployment = Config.schema(Environment, "ENVIRONMENT").pipe(Config.withDefault("production"))

/**
 * One OAuth client: `<PROVIDER>_CLIENT_ID`, `<PROVIDER>_CLIENT_SECRET` and `<PROVIDER>_CLIENT_SCOPES`. Each is
 * undefined when unset.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OAuthClient {
  readonly id: string | undefined
  readonly secret: Redacted.Redacted<string> | undefined
  readonly scopes: string | undefined
}

/**
 * One OAuth client an operator configured for an imported API's callback in `OPENAPI_OAUTH_CLIENTS`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ConfiguredApiClient = Schema.Struct({
  id: Schema.NonEmptyString,
  secret: Schema.String,
  method: ApiConsent.fields.method
})

/**
 * Integration settings:
 * - `fixtureOrigin` is `PROVIDER_FIXTURE_ORIGIN` when `FIXTURES` is on, and otherwise undefined. Each caller checks
 *   that it is a loopback origin.
 * - `posthogOrigins` and `webhookDestinations` are the extra allowed origins in `POSTHOG_ORIGINS` and the exact
 *   webhook URLs in `WEBHOOK_DESTINATIONS`.
 * - `apiClients` is `OPENAPI_OAUTH_CLIENTS`, the JSON record of OpenAPI OAuth clients by callback. A malformed value
 *   fails the layer, naming the key.
 * - `oauth` holds each provider's OAuth client, and `githubInstallationId` is `GITHUB_INSTALLATION_ID`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class IntegrationsConfig extends Context.Service<IntegrationsConfig, {
  readonly fixtureOrigin: string | undefined
  readonly posthogOrigins: ReadonlyArray<string>
  readonly webhookDestinations: ReadonlyArray<string>
  readonly apiClients: Redacted.Redacted<Readonly<Record<string, typeof ConfiguredApiClient.Type>>>
  readonly oauth: Readonly<Record<typeof OAuthProvider.Type, OAuthClient>>
  readonly githubInstallationId: string | undefined
}>()("@envoyos/integrations/IntegrationsConfig") {
  static readonly layer = Layer.effect(
    IntegrationsConfig,
    Effect.gen(function*() {
      const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
      const fixtureOrigin = yield* optional(Config.String("PROVIDER_FIXTURE_ORIGIN"))
      const posthogOrigins = yield* list("POSTHOG_ORIGINS")
      const webhookDestinations = yield* list("WEBHOOK_DESTINATIONS")
      const apiClients = yield* Config.schema(
        Schema.fromJsonString(Schema.Record(Schema.String, ConfiguredApiClient)),
        "OPENAPI_OAUTH_CLIENTS"
      ).pipe(Config.withDefault({}), Config.map(Redacted.make))
      const githubInstallationId = yield* optional(Config.String("GITHUB_INSTALLATION_ID"))

      const oauth = Object.fromEntries(
        yield* Effect.forEach(OAuthProvider.literals, (provider) =>
          Effect.gen(function*() {
            const prefix = provider.toUpperCase() + "_CLIENT_"
            const client: OAuthClient = {
              id: yield* optional(Config.String(prefix + "ID")),
              secret: yield* optional(Config.Redacted(prefix + "SECRET")),
              scopes: yield* optional(Config.String(prefix + "SCOPES"))
            }

            return [provider, client] as const
          }))
      ) as Record<typeof OAuthProvider.Type, OAuthClient>

      return {
        fixtureOrigin: fixtures ? fixtureOrigin : undefined,
        posthogOrigins,
        webhookDestinations,
        apiClients,
        oauth,
        githubInstallationId
      }
    })
  )
}
