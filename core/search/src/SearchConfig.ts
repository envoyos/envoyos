/**
 * Search settings, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, type Redacted, Schema } from "effect"

/**
 * Search settings:
 * - `external` is the lexical index of `SEARCH_PROVIDER`, with `SEARCH_URL`, `SEARCH_KEY` and `SEARCH_INDEX`. The
 *   default `postgres` provider has none. Each call validates the URL and index name.
 * - `batchSize` is `SEARCH_BATCH_SIZE`, 1 to 200 documents per external delivery.
 * - `embedBatch` is `SEARCH_EMBED_BATCH`, 1 to 128 queued documents claimed per embedding pass, and so the inputs of
 *   one embedding call.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SearchConfig extends Context.Service<SearchConfig, {
  readonly external:
    | {
      readonly provider: "meilisearch" | "typesense"
      readonly url: string
      readonly key: Redacted.Redacted<string>
      readonly index: string
    }
    | undefined
  readonly batchSize: number
  readonly embedBatch: number
}>()("@envoyos/search/SearchConfig") {
  static readonly layer = Layer.effect(
    SearchConfig,
    Effect.gen(function*() {
      const provider = yield* Config.Literals(["postgres", "meilisearch", "typesense"], "SEARCH_PROVIDER").pipe(
        Config.withDefault("postgres")
      )
      const external = provider === "postgres" ? undefined : {
        provider,
        url: yield* Config.NonEmptyString("SEARCH_URL"),
        key: yield* Config.Redacted("SEARCH_KEY"),
        index: yield* Config.NonEmptyString("SEARCH_INDEX")
      }
      const batchSize = yield* Config.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })),
        "SEARCH_BATCH_SIZE"
      ).pipe(Config.withDefault(50))
      const embedBatch = yield* Config.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 128 })),
        "SEARCH_EMBED_BATCH"
      ).pipe(Config.withDefault(32))

      return { external, batchSize, embedBatch }
    })
  )
}
