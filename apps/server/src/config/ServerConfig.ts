/**
 * Server configuration at the process boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications } from "@envoyos/fixture-contract/Applications"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { Config, Effect, Schema } from "effect"
import { isIPv4 } from "node:net"

import { applications } from "./Applications.ts"

/**
 * Reads the bind address, role, public domain and enabled applications.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const serverConfig = Effect.gen(function*() {
  const branding = yield* installationConfig
  const { domain } = branding
  const https = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))

  const revision = yield* Config.schema(
    Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)),
    "REVISION"
  ).pipe(Config.withDefault("development"))

  const role = yield* Config.Literals(["all", "api", "scheduler", "worker", "recovery"], "ROLE").pipe(
    Config.withDefault("all")
  )
  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
  // Native Linux Docker reaches the development API through its bridge address.
  const bind = yield* Config.schema(
    fixtures ? Schema.String.check(Schema.makeFilter(isIPv4)) : Schema.Literals(["127.0.0.1", "0.0.0.0"]),
    "BIND"
  ).pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(8080))
  const disabled = yield* Config.String("DISABLED").pipe(Config.withDefault(""))

  const apps = yield* Effect.try(() =>
    applications(
      domain,
      fixtures ? fixtureApplications(domain) : [],
      disabled.split(",").filter(Boolean)
    )
  )

  return {
    role,
    bind,
    branding,
    revision,
    domain,
    port,
    fixtures,
    suffix: https === 443 ? "" : ":" + https,
    apps
  }
})

/**
 * Validated runtime configuration shared by server roles.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ServerConfig = Effect.Success<typeof serverConfig>
