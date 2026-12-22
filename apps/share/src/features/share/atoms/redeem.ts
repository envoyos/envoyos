/**
 * Redeem the link fragment once. A second redemption could spend another use of a limited link, so nothing here
 * retries.
 * @stability unstable
 * @since 0.0.1
 */
import { identityShare } from "@envoyos/api/IdentityShare"
import * as Endpoint from "@envoyos/client/Endpoint"
import type { ShareRedeem } from "@envoyos/protocol/Sharing"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { exchange, shareRuntime, withSession } from "./shareRuntime.ts"

const redeemShare = Endpoint.make(identityShare.endpoints["share-redeem"], withSession())

/**
 * Failed redemptions in this page. The form shows the failure after the first one.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const attemptsAtom = Atom.make(0)

/**
 * Redeem the fragment with the passphrase, when the owner set one. Success holds the grant.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const redeemAtom = shareRuntime.fn<typeof ShareRedeem.Type>()(
  Effect.fnUntraced(function*(payload, get) {
    return yield* exchange(redeemShare({ payload })).pipe(
      Effect.tapError(() => Effect.sync(() => get.set(attemptsAtom, get(attemptsAtom) + 1)))
    )
  })
).pipe(Atom.keepAlive)
