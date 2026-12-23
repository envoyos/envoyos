/**
 * Signed installed-app decisions. The app verifies them with the proof key it derives from its own credential.
 * @stability unstable
 * @since 0.0.1
 */
import { type Decision, decisionDomain } from "@envoyos/sdk/Installation"
import { createHmac } from "node:crypto"

/**
 * Serializes a decision once and signs that exact string, so neither side canonicalizes JSON. `key` is the
 * installation's proof key (`@envoyos/applications/ProofKey`), the same key that signs document requests.
 * @internal
 */
export const sign = (key: string, decision: typeof Decision.Type) => {
  const body = JSON.stringify(decision)

  return { body, proof: createHmac("sha256", key).update(decisionDomain + body).digest("base64url") }
}
