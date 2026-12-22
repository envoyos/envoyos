/**
 * The installation's binding to its issuer: its settings and the client that dials the issuer. Only the dial address
 * changes with the transport. The issuer in proofs and replies stays public.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, type Redacted, Schema, SchemaIssue } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import * as RuntimeConfig from "./RuntimeConfig.ts"

/**
 * Every installation setting, read once. The issuer and the application must be different origins, so a session
 * cookie for one never reaches the other.
 * @internal
 */
export const installationConfig = Config.all({
  issuer: RuntimeConfig.issuer,
  origin: RuntimeConfig.origin,
  installation: RuntimeConfig.installation,
  credential: RuntimeConfig.credential,
  transport: RuntimeConfig.transport
}).pipe(Config.flatMap((config) =>
  config.issuer === config.origin
    ? Config.fail(
      new Schema.SchemaError(
        new SchemaIssue.Pointer(
          ["ENVOYOS_ORIGIN"],
          new SchemaIssue.InvalidValue({ message: "must differ from ENVOYOS_ISSUER" })
        )
      )
    )
    : Config.succeed(config)
))

/** @internal */
export const issuerTransport = Effect.fnUntraced(function*(issuer: string) {
  const mode = yield* RuntimeConfig.transport
  if (mode === "public") return { mode, address: issuer }

  const id = yield* RuntimeConfig.installation
  return { mode, address: "http://" + id + ".issuer.invalid:8081" }
})

/** @internal */
export const issuerClient = Effect.fnUntraced(function*(issuer: string, credential: Redacted.Redacted<string>) {
  const client = yield* HttpClient.HttpClient
  const { address, mode } = yield* issuerTransport(issuer)

  return (route: "session" | "worker", input: unknown) =>
    client.execute(
      HttpClientRequest.post(address + "/installed/" + route).pipe(
        HttpClientRequest.bearerToken(credential),
        HttpClientRequest.bodyJsonUnsafe(input)
      )
    ).pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.withSpan("Issuer." + route, { attributes: { transport: mode } })
    )
})
