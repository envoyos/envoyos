/**
 * Process settings for model routing, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, Schema } from "effect"

/**
 * Model routing settings:
 * - `embeddings` is `EMBEDDINGS_PROVIDER`, the engine that serves embedding calls.
 * - `fixture` is `AI_FIXTURE_ORIGIN` when `FIXTURES` is on, and otherwise undefined. Every provider call then goes to
 *   that local origin.
 * - `paused` is `AI_PAUSED`. A paused process reserves no new dispatch.
 * - `ollamaOrigin` is `AI_OLLAMA_ORIGIN`. Each call validates it as a private address.
 * - `cloudflareAccount` is `AI_CLOUDFLARE_ACCOUNT`, the Workers AI account id.
 * - `compatibleBase` is `AI_COMPATIBLE_BASE`, the remote OpenAI-compatible base URL. Each call validates it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AIConfig extends Context.Service<AIConfig, {
  readonly embeddings: "gateway" | "ollama" | "fixtures"
  readonly fixture: string | undefined
  readonly paused: boolean
  readonly ollamaOrigin: string
  readonly cloudflareAccount: string | undefined
  readonly compatibleBase: string | undefined
}>()("@envoyos/ai/AIConfig") {
  static readonly layer = Layer.effect(
    AIConfig,
    Effect.gen(function*() {
      const embeddings = yield* Config.Literals(["gateway", "ollama", "fixtures"], "EMBEDDINGS_PROVIDER").pipe(
        Config.withDefault("gateway")
      )
      const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
      const fixture = yield* Config.String("AI_FIXTURE_ORIGIN").pipe(Config.withDefault(""))
      const paused = yield* Config.Boolean("AI_PAUSED").pipe(Config.withDefault(false))
      const ollamaOrigin = yield* Config.String("AI_OLLAMA_ORIGIN").pipe(Config.withDefault("http://127.0.0.1:11434"))
      const cloudflareAccount = yield* Config.option(
        Config.schema(Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)), "AI_CLOUDFLARE_ACCOUNT")
      )
      const compatibleBase = yield* Config.option(Config.String("AI_COMPATIBLE_BASE"))

      return {
        embeddings,
        fixture: fixtures && fixture ? fixture : undefined,
        paused,
        ollamaOrigin,
        cloudflareAccount: Option.getOrUndefined(cloudflareAccount),
        compatibleBase: Option.getOrUndefined(compatibleBase)
      }
    })
  )
}
