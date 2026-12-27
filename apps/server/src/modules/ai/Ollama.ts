/**
 * Picks default models among those an Ollama server has installed, by the abilities and sizes it reports.
 *
 * @see https://github.com/ollama/ollama/blob/main/docs/api.md for the listing and detail calls.
 * @stability unstable
 * @since 0.0.1
 */
import { endpoint } from "@envoyos/ai/providers/Transport"
import { EmbeddingDimension, Profile } from "@envoyos/protocol/ai/Profiles"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

import type { Choice } from "./Recommendations.ts"

const Tags = Schema.Struct({
  models: Schema.Array(Schema.Struct({
    name: Profile.fields.model,
    size: Schema.Finite,
    remote_host: Schema.optionalKey(Schema.String)
  }))
})
const Details = Schema.Struct({
  capabilities: Schema.optionalKey(Schema.Array(Schema.String)),
  model_info: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown))
})

// A small server answers long prompts slowly and cuts those past its own window.
const longestContext = 32_768

const send = Effect.fnUntraced(
  function*<A>(request: HttpClientRequest.HttpClientRequest, schema: Schema.Codec<A, unknown>) {
    const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)

    return yield* client.execute(request).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)))
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.timeout("10 seconds")
)

const lengthOf = (info: Readonly<Record<string, unknown>>, name: string) => {
  const value = info[String(info["general.architecture"]) + "." + name]

  return typeof value === "number" && value > 0 ? Math.floor(value) : undefined
}

/**
 * The largest installed text model as smart, preferring one that uses tools, the smallest as fast, and an embedding
 * model whose vectors search can index. `wanted` names the owner's own choice per tier. Models that Ollama forwards to
 * its cloud are left out, because private prompts must stay on the server.
 *
 * @internal
 */
export const localChoices = Effect.fnUntraced(function*(
  baseUrl: string | undefined,
  wanted: { readonly smart?: string; readonly fast?: string }
) {
  const base = yield* endpoint({ provider: "ollama", ...baseUrl !== undefined && { baseUrl } }).pipe(
    Effect.mapError(({ detail }) => new Invalid({ field: "baseUrl", ...detail !== undefined && { detail } }))
  )
  const origin = base.replace(/\/v1$/, "")
  const silent = new Unavailable({
    detail: "Ollama does not answer at " + origin.slice(0, 80) + ". Start it and let it listen on that address."
  })

  const { models } = yield* send(HttpClientRequest.get(origin + "/api/tags"), Tags).pipe(Effect.mapError(() => silent))
  const installed = models.filter((model) => model.remote_host === undefined)

  const known = yield* Effect.forEach(installed, ({ name, size }) =>
    send(
      HttpClientRequest.post(origin + "/api/show").pipe(HttpClientRequest.bodyJsonUnsafe({ model: name })),
      Details
    ).pipe(
      Effect.map(({ capabilities = [], model_info: info = {} }) => ({
        name,
        size,
        can: new Set(capabilities),
        context: Math.min(lengthOf(info, "context_length") ?? 4096, longestContext),
        dimension: lengthOf(info, "embedding_length")
      })),
      Effect.mapError(() => silent)
    ), { concurrency: 4 })

  const texts = known.filter((model) => model.can.has("completion")).sort((left, right) => left.size - right.size)
  if (!texts.length) {
    return yield* new Invalid({
      field: "baseUrl",
      detail: "Ollama has no text model installed. Run `ollama pull` with a model on that server, then try again."
    })
  }

  const suggested = {
    smart: [...texts].reverse().find((model) => model.can.has("tools")) ?? texts[texts.length - 1],
    fast: texts[0]
  }

  const choices: Array<Choice> = []
  for (const tier of ["smart", "fast"] as const) {
    const name = wanted[tier]
    const model = name === undefined
      ? suggested[tier]
      : texts.find((item) => item.name === name || item.name === name + ":latest")
    if (!model) {
      return yield* new Invalid({
        field: "models",
        detail: "Ollama has no text model named " + (name ?? "").slice(0, 80) + "."
      })
    }

    choices.push({
      tier,
      model: model.name,
      modes: ["text", "structured", ...model.can.has("vision") ? ["vision" as const] : []],
      context: model.context,
      maxTokens: Math.min(8000, model.context),
      streaming: true,
      tools: model.can.has("tools")
    })
  }

  const accepts = Schema.is(EmbeddingDimension)
  for (const { name, can, context, dimension } of known) {
    if (!can.has("embedding") || !accepts(dimension)) continue

    choices.push({
      tier: "embedding",
      model: name,
      modes: ["embedding"],
      dimension,
      context,
      maxTokens: 1,
      streaming: false,
      tools: false
    })
    break
  }

  return choices
})
