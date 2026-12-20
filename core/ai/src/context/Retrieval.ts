/**
 * Resolve live resources twice and present retrieved text as quoted, untrusted evidence.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Principal } from "@envoyos/integrations/Authority"
import type { query } from "@envoyos/protocol/Knowledge"
import { search } from "@envoyos/search/Documents"
import type { Provider } from "@envoyos/search/Providers"
import { Effect } from "effect"

import { reject } from "../Errors.ts"
import { active, vector, viewer } from "./Indexing.ts"

/**
 * Hybrid retrieval degrades to lexical search when an embedding provider is disabled.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retrieve = Effect.fn("Knowledge.retrieve")(
  function*(
    actor: Principal,
    app: string,
    sources: ReadonlyArray<Provider>,
    request: typeof query.Type,
    privateOnly = false
  ) {
    if (!actor.apps.includes(app)) return yield* reject("Denied")

    const providers = sources.filter((source) => source.app === app)
    const audience = viewer(actor)
    const index = request.strategy === "lexical" ? undefined : yield* active(actor, app)
    const permitted = !privateOnly || index?.config.privacy === "private" || index?.config.privacy === "restricted"

    if (!permitted && index && request.strategy === "semantic") return yield* reject("Denied")

    const values = index && permitted ?
      yield* vector(actor, app, index.config, [request.query]).pipe(
        Effect.map(([values]) => values),
        Effect.catchTag(
          "AIError",
          (error) => request.strategy === "hybrid" ? Effect.succeed(undefined) : Effect.fail(error)
        )
      ) :
      undefined

    if (request.strategy === "semantic" && !values) return yield* reject("Unavailable")

    const result = yield* search(providers, audience, request.query, {
      limit: request.limit,
      semantic: Boolean(values),
      ...index && values ? { vector: { model: index.model, values, only: request.strategy === "semantic" } } : {}
    })

    // A UTF-8 byte per token is a conservative ceiling without a provider-specific tokenizer.
    let remaining = Math.min(request.bytes, request.tokens) - 2
    const citations = []

    for (const item of result.items) {
      const source = providers.find((source) => source.kind === item.kind)

      if (!source) continue

      const record = yield* source.resolve(audience, item.id)

      if (!record || record.deleted || record.owner !== actor.owner || record.id !== item.id) continue

      const citation = {
        app,
        kind: item.kind,
        id: item.id,
        revision: record.revision,
        title: record.title,
        link: item.link,
        text: ""
      }
      const overhead = Buffer.byteLength(JSON.stringify(citation)) + 1

      if (overhead >= remaining) continue

      for (const character of record.text) {
        const size = Buffer.byteLength(JSON.stringify(character)) - 2

        if (size > remaining - overhead) break

        citation.text += character
        remaining -= size
      }

      remaining -= overhead
      citations.push(citation)
    }

    return { citations, model: values ? index?.model ?? null : null }
  }
)
