/**
 * The key Core signs its proofs to an installed app with: decisions, document requests and reference requests. The
 * app derives it from its credential. Core derives it once, when it learns the credential, and keeps it sealed under
 * the vault beside the credential digest, so a copy of the database signs nothing.
 * @stability unstable
 * @since 0.0.1
 */
import { Credentials } from "@envoyos/identity/Credentials"
import { VaultError } from "@envoyos/identity/Vault"
import { proofKeyDomain } from "@envoyos/sdk/Installation"
import { Effect, Redacted } from "effect"
import { createHmac } from "node:crypto"

const purpose = "installation-proof-key"

/**
 * Derives the proof key from an installation credential: HMAC-SHA256 of `proofKeyDomain` keyed with the credential,
 * in base64url. This derivation is part of the app wire contract.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const derive = (credential: Redacted.Redacted<string>) =>
  Redacted.make(createHmac("sha256", Redacted.value(credential)).update(proofKeyDomain).digest("base64url"))

/**
 * Seals a proof key for one installation, ready for its `proofKey` column.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const seal = Effect.fnUntraced(function*(installation: string, key: Redacted.Redacted<string>) {
  const credentials = yield* Credentials

  return yield* credentials.sealValue(purpose, installation, key)
})

/**
 * Opens an installation's proof key. Fails with `VaultError` when the row has none or it does not open.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const open = Effect.fnUntraced(function*(row: { readonly id: string; readonly proofKey: string | null }) {
  if (row.proofKey === null) return yield* new VaultError()

  const credentials = yield* Credentials
  const key = yield* credentials.openValue(purpose, row.id, row.proofKey)

  return Redacted.value(key)
})
