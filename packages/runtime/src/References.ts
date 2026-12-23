/**
 * Reference resolution for an installed app: answering Core's signed `/envoyos/resolve` for the app's own records, and
 * asking Core to resolve references for the signed-in person, from the backend or for the app's own frontend.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import {
  Answer,
  type LocalReference,
  Resolutions,
  ResolveQuery,
  ResolveRequest,
  resolveTags,
  type Viewer
} from "@envoyos/sdk/References"
import type { Reference } from "@envoyos/sdk/Resource"
import { Array, Clock, Effect, Layer, Option, Schema } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { fresh, missing, unavailable, verifier } from "./CoreProof.ts"
import { InstalledSession } from "./Installed.ts"
import { failureStatus } from "./ServiceResponse.ts"

const query = Schema.decodeUnknownEffect(Schema.fromJsonString(ResolveQuery), { onExcessProperty: "error" })
// An answer with fields the contract does not declare is refused, so an app cannot leak them to Core.
const answers = Schema.decodeUnknownEffect(Schema.Array(Schema.UndefinedOr(Answer)), { onExcessProperty: "error" })

// An app's resolver broke the contract. It is logged and answered with 503, and never reaches Core.
class ResolverError extends Schema.TaggedError<ResolverError>()("ResolverError", { reason: Schema.Literal("Count") }) {}

// Fifty references of 256 characters each, at up to six bytes per character, fit with room for the envelope.
const queryBytes = 131072

/**
 * Mount only in installed mode. Answers Core's signed batch for the app's own records. `resolve` gets the viewer and
 * the queried records, and returns one entry per record in the same order: the viewer's access, the title and the
 * local path, or `undefined` for a record the app does not have. Give `access: "none"` for a record the viewer may
 * not see; Core then shows no title. Do not call back into Core. A failing `resolve`, or one that returns the wrong
 * number of entries, is logged and answered with 503, so Core reports the records as unavailable, not missing.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const resolver = <E, R>(
  resolve: (
    viewer: Viewer,
    references: ReadonlyArray<typeof LocalReference.Type>
  ) => Effect.Effect<ReadonlyArray<Answer | undefined>, E, R>
) =>
  Layer.unwrap(Effect.gen(function*() {
    const { read, reply } = yield* verifier

    return HttpRouter.add(
      "POST",
      "/envoyos/resolve",
      Effect.gen(function*() {
        const raw = yield* read(resolveTags.query, queryBytes)
        if (Option.isNone(raw)) return missing

        const decoded = yield* query(raw.value).pipe(Effect.option)
        if (Option.isNone(decoded)) return missing

        const { viewer, references, at, nonce } = decoded.value
        if (!fresh(at, yield* Clock.currentTimeMillis)) return missing

        const found = yield* resolve(viewer, references).pipe(Effect.flatMap(answers))
        if (found.length !== references.length) return yield* new ResolverError({ reason: "Count" })

        const items = Array.zipWith(
          references,
          found,
          (reference, answer) => answer ? { ...reference, found: true, ...answer } : { ...reference, found: false }
        )

        return reply(resolveTags.reply, JSON.stringify({ nonce, items }))
      }).pipe(
        // A failing resolver is an outage, not a set of missing records.
        Effect.tapCause((cause) =>
          Effect.logError("Reference resolution failed", cause).pipe(Effect.annotateLogs({ reason: "Resolver" }))
        ),
        Effect.catchCause(() => Effect.succeed(unavailable))
      )
    )
  }))

/**
 * Resolves up to 50 references for the signed-in person, in request order. Needs the `references.resolve`
 * capability in the manifest. The app's own references always resolve. Another app's resolve only for the owner,
 * with the capability granted and a granted `references` use of that app; otherwise they come back `denied`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolve = Effect.fn("References.resolve")(function*(references: ReadonlyArray<Reference>) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("references.resolve", "*", { references: [...references] })

  return (yield* Schema.decodeUnknownEffect(Resolutions)(value)).items
})

/**
 * Serves `POST /api/envoyos/references/resolve` (the `references` group in `@envoyos/sdk/References`) to the app's own
 * frontend. Provide the app's `protect` or `protectWith` middleware, which checks the session and its CSRF proof.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const routes = HttpRouter.add(
  "POST",
  "/api/envoyos/references/resolve",
  Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const body = yield* request.json.pipe(
      Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(queryBytes)),
      Effect.flatMap(Schema.decodeUnknownEffect(ResolveRequest, { onExcessProperty: "error" })),
      Effect.option
    )
    if (Option.isNone(body)) return HttpServerResponse.empty({ status: 400 })

    return yield* resolve(body.value.references).pipe(
      Effect.map((items) => HttpServerResponse.jsonUnsafe({ items })),
      Effect.catch((error) =>
        Effect.succeed(
          HttpServerResponse.empty({
            status: error instanceof AccessDenied ? 403 : Schema.isSchemaError(error) ? 502 : failureStatus(error)
          })
        )
      )
    )
  })
)
