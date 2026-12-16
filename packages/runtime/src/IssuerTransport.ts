/**
 * Only the dial address changes. The issuer in proofs and replies stays public.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, type Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

/** @internal */
export const issuerTransport = Effect.fnUntraced(function*(issuer: string) {
  const mode = yield* Config.Literals(["public", "private"], "ENVOYOS_TRANSPORT").pipe(Config.withDefault("public"))
  if (mode === "public") return { mode, address: issuer }

  const id = yield* Config.schema(Schema.String.check(Schema.isUUID()), "ENVOYOS_INSTALLATION")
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
