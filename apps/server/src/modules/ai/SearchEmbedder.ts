/**
 * Search embeddings through the Core AI gateway's `system/search-embedding` role.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { AIConfig } from "@envoyos/ai/AIConfig"
import type { AIError } from "@envoyos/ai/Errors"
import { embed } from "@envoyos/ai/Gateway"
import { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { Embedder, EmbeddingError } from "@envoyos/search/Embedder"
import { isNull } from "drizzle-orm"
import { Effect, Layer } from "effect"
import type { HttpClient } from "effect/http"

// Maps a gateway failure to the search queue's reasons. `Budget`, `Limited` and `Unavailable` pass on their own, and
// so do the owner-fixable `Unpriced` (catalog prices refresh daily) and `Denied` (a privacy or provider setting):
// queued rows wait for them without counting an attempt. `Malformed` and the rest count one.
const reason = (error: AIError): EmbeddingError["reason"] => {
  switch (error.reason) {
    case "Budget":
    case "Limited":
    case "Unavailable":
    case "Malformed":
      return error.reason
    case "Interrupted":
    case "Unknown":
    case "Conflict":
    case "Unpriced":
    case "Denied":
      return "Unavailable"
    default:
      return "Invalid"
  }
}

/**
 * Charges every search embedding to the installation owner. Without an enrolled owner the call fails `Invalid`.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const searchEmbedder = Layer.effect(
  Embedder,
  Effect.gen(function*() {
    const context = yield* Effect.context<
      Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
    >()

    return Embedder.of({
      embed: Effect.fnUntraced(
        function*(request) {
          const db = yield* Database
          const [account] = yield* db.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))

          if (!account) return yield* new EmbeddingError({ reason: "Invalid" })

          const result = yield* embed(
            { owner: account.id, apps: ["system"], fresh: false, trace: request.trace },
            "system",
            { key: request.key, profile: "search-embedding", privacy: request.privacy, inputs: request.inputs }
          ).pipe(Effect.mapError((error) => new EmbeddingError({ reason: reason(error) })))

          return {
            vectors: result.vectors,
            dimension: result.dimension,
            profile: result.profile,
            provider: result.provider,
            model: result.model
          }
        },
        Effect.provide(context)
      )
    })
  })
)
