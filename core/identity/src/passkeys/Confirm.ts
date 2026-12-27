/**
 * Passkey checks that confirm the signed-in owner without starting a new session.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, lte } from "drizzle-orm"
import { Effect } from "effect"

import { RequestContext } from "../Contract.ts"
import { challenges } from "./Schema.ts"
import { authenticate, optionsFor } from "./WebAuthn.ts"

/**
 * Starts a passkey check for `owner` and stores its challenge for two minutes. No other ceremony accepts it.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const beginConfirm = Effect.fn("Passkeys.beginConfirm")(function*(owner: OwnerId) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const options = yield* optionsFor(null, false, "")

  yield* tx.delete(challenges).where(lte(challenges.expiresAt, now))
  yield* tx.insert(challenges).values({
    challenge: sha256Base64Url(options.challenge),
    mode: "confirm",
    subject: owner,
    expiresAt: now + 120_000
  })

  return { challenge: options.challenge, options }
})

/**
 * Spends a challenge from `beginConfirm` and answers whether it was live. Commit this before `matchesPasskey`, so a
 * response that fails verification cannot retry the same challenge.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const spendConfirm = Effect.fn("Passkeys.spendConfirm")(function*(owner: OwnerId, challenge: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const spent = yield* tx.delete(challenges).where(and(
    eq(challenges.challenge, sha256Base64Url(challenge)),
    eq(challenges.mode, "confirm"),
    eq(challenges.subject, owner),
    gt(challenges.expiresAt, now)
  )).returning({ challenge: challenges.challenge })

  return spent.length > 0
})

/**
 * Answers whether the browser's response to a spent challenge proves one of the owner's passkeys. `related` lists the
 * origins besides Home that may ask for them. Fails with `Invalid` for a malformed response.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const matchesPasskey = Effect.fn("Passkeys.matches")(
  function*(owner: OwnerId, challenge: string, credential: unknown, related: ReadonlyArray<string>) {
    return (yield* authenticate(challenge, credential, related)) === owner
  },
  Effect.catchIf((error) => error instanceof Unauthorized, () => Effect.succeed(false))
)
