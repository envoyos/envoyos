/**
 * Authenticated read-only projection for the installation's Core. Never runs with a browser session.
 * @stability unstable
 * @since 0.0.1
 */
import { DocumentQuery, documentTags, DocumentView } from "@envoyos/sdk/Sharing"
import { Clock, Effect, Layer, Option, Schema } from "effect"
import { HttpRouter } from "effect/http"

import { fresh, missing, unavailable, verifier } from "./CoreProof.ts"

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(DocumentQuery), { onExcessProperty: "error" })

/**
 * Mount only in installed mode. Resolve a single eligible record by its stable UUID.
 * Return undefined for deleted or private records. Do not call back into the issuer. A failure of `resolve` is logged
 * with its cause and answered with 503, so an outage never reads as a deleted record.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const documentResolver = <E, R>(
  resolve: (resource: string, id: string) => Effect.Effect<typeof DocumentView.Type | undefined, E, R>
) =>
  Layer.unwrap(Effect.gen(function*() {
    const { installation, read, reply } = yield* verifier

    return HttpRouter.add(
      "POST",
      "/envoyos/document",
      Effect.gen(function*() {
        const raw = yield* read(documentTags.query, 4096)
        if (Option.isNone(raw)) return missing

        const query = yield* decode(raw.value).pipe(Effect.option)
        if (Option.isNone(query)) return missing

        const { descriptor, at, nonce } = query.value
        const now = yield* Clock.currentTimeMillis
        if (!fresh(at, now) || descriptor.expiresAt <= now || descriptor.installation !== installation) return missing

        const found = yield* resolve(descriptor.resource, descriptor.id)
        if (!found) return missing
        const view = yield* Schema.decodeUnknownEffect(DocumentView, { onExcessProperty: "error" })(found)

        return reply(documentTags.view, JSON.stringify({ nonce, view }))
      }).pipe(
        // A failing resolver is an outage, not a missing document.
        Effect.tapCause((cause) =>
          Effect.logError("Document resolution failed", cause).pipe(Effect.annotateLogs({ reason: "Resolver" }))
        ),
        Effect.catch(() => Effect.succeed(unavailable))
      )
    )
  }))
