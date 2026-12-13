import { catalogEntry } from "@envoyos/protocol/AI"
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http"

const provider = Schema.Struct({ models: Schema.Record(Schema.String, Schema.Unknown) })
const catalog = Schema.Struct({ anthropic: provider, openai: provider })
const model = Schema.Struct({
  id: Schema.String,
  tool_call: Schema.Literal(true),
  structured_output: Schema.Literal(true),
  modalities: Schema.Struct({ input: Schema.Array(Schema.String), output: Schema.Array(Schema.String) }),
  limit: Schema.Struct({ context: Schema.Int, output: Schema.Int }),
  cost: Schema.Struct({ input: Schema.Finite, output: Schema.Finite, cache_read: Schema.optionalKey(Schema.Finite) })
})

/**
 * Keep provider model IDs separate and convert USD per million tokens to microdollars once.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const pricesFrom = Effect.fnUntraced(function*(body: unknown) {
  const source = yield* Schema.decodeUnknownEffect(catalog)(body)
  const entries: Array<typeof catalogEntry.Type> = []
  for (const provider of ["anthropic", "openai"] as const) {
    for (const [id, item] of Object.entries(source[provider].models)) {
      if (
        !Schema.is(model)(item) || item.id !== id || !item.modalities.input.includes("image") ||
        !item.modalities.output.includes("text") || item.limit.context < 96000 || item.limit.output < 8000
      ) continue
      const rate = {
        provider,
        model: id,
        input: Math.round(item.cost.input * 1e6),
        output: Math.round(item.cost.output * 1e6),
        ...(item.cost.cache_read === undefined ? {} : { cached: Math.round(item.cost.cache_read * 1e6) })
      }
      if (Schema.is(catalogEntry)(rate)) entries.push(rate)
    }
  }
  return entries.sort((a, b) => a.model.localeCompare(b.model))
})

/**
 * Only public catalog data crosses the provider boundary.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogPrices = HttpClient.get("https://models.dev/api.json").pipe(
  Effect.flatMap(HttpClientResponse.filterStatusOk),
  Effect.flatMap((response) => response.json),
  Effect.flatMap(pricesFrom),
  Effect.timeout("8 seconds"),
  Effect.provide(FetchHttpClient.layer)
)
