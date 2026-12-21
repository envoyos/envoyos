/**
 * Verification of the signed decisions the issuer returns for `Authorize`.
 * @stability unstable
 * @since 0.0.1
 */
import { Decision, decisionDomain } from "@envoyos/sdk/Installation"
import { Effect, Schema } from "effect"
import { createHmac, timingSafeEqual } from "node:crypto"

import { IssuerUnavailable } from "./ServiceResponse.ts"

interface Binding {
  readonly installation: string
  readonly issuer: string
  readonly application: string
  readonly origin: string
}

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Decision), { onExcessProperty: "error" })

/**
 * Accepts a decision only when its proof verifies with `key`, the SHA-256 of the app credential in base64url, and when
 * it names this installation and the token whose digest is `token`. Anything else fails with `IssuerUnavailable`, so a
 * rewritten or misdirected reply fails closed.
 * @internal
 */
export const verify = Effect.fnUntraced(
  function*(key: string, binding: Binding, token: string, reply: { readonly body: string; readonly proof: string }) {
    const expected = createHmac("sha256", key).update(decisionDomain + reply.body).digest("base64url")
    if (!timingSafeEqual(Buffer.from(reply.proof), Buffer.from(expected))) return yield* new IssuerUnavailable()

    const decision = yield* decode(reply.body).pipe(Effect.mapError(() => new IssuerUnavailable()))
    if (
      decision.installation !== binding.installation || decision.issuer !== binding.issuer ||
      decision.origin !== binding.origin || decision.application !== binding.application ||
      decision.token !== token
    ) return yield* new IssuerUnavailable()

    return decision
  }
)
