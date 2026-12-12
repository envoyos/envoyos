import { fixtureApplications } from "@envoyos/protocol/Application"
import { Config, Effect, Schema } from "effect"

import { applications } from "./Applications.ts"

export const serverConfig = Effect.gen(function*() {
  const domain = yield* Config.String("ENVOYOS_DOMAIN").pipe(Config.withDefault("envoyos.localhost"))
  const https = yield* Config.Port("ENVOYOS_HTTPS_PORT").pipe(Config.withDefault(443))

  const revision = yield* Config.schema(
    Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)),
    "ENVOYOS_REVISION"
  ).pipe(Config.withDefault("development"))

  const role = yield* Config.Literal("all", "ENVOYOS_ROLE").pipe(Config.withDefault("all"))
  const bind = yield* Config.Literals(["127.0.0.1", "0.0.0.0"], "ENVOYOS_BIND").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("ENVOYOS_PORT").pipe(Config.withDefault(8080))

  const fixtures = yield* Config.Boolean("ENVOYOS_FIXTURES").pipe(Config.withDefault(false))
  const disabled = yield* Config.String("ENVOYOS_DISABLED").pipe(Config.withDefault(""))

  const apps = yield* Effect.try(() =>
    applications(domain, fixtures ? fixtureApplications(domain) : [], disabled.split(",").filter(Boolean))
  )

  return { role, bind, revision, domain, port, fixtures, suffix: https === 443 ? "" : ":" + https, apps }
})

export type ServerConfig = Effect.Success<typeof serverConfig>
