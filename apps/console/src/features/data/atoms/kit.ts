/**
 * Create a recovery kit on the host, or prove a saved one opens.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { confirmKit, prepareKit, RecoveryKitError } from "@envoyos/protocol/RecoveryKit"
import { Effect, type Redacted } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * What the kit dialog submits: the passphrase, and the saved kit when verifying one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface KitInput {
  readonly passphrase: Redacted.Redacted<string>
  readonly file?: File | undefined
}

/**
 * Derive the kit key in this browser, or decrypt the saved kit to prove possession, then queue the request on the
 * host. The passphrase never leaves the browser. A file that does not open with the passphrase fails
 * `RecoveryKitError` `Invalid`; a failed key derivation fails `Crypto`; the submit fails with the host request's
 * typed errors, such as `FreshSignInRequired`. Only host reads refresh.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const kitRequest = EnvoyosApiClient.runtime.fn<KitInput>()(
  Effect.fnUntraced(function*({ passphrase, file }) {
    const request = file === undefined ? yield* prepareKit(passphrase) : yield* Effect.tryPromise({
      try: () => file.arrayBuffer(),
      catch: () => new RecoveryKitError({ reason: "Invalid" })
    }).pipe(Effect.flatMap((bytes) => confirmKit(new Uint8Array(bytes), passphrase)))
    const client = yield* EnvoyosApiClient

    return yield* client.installations.submit({ payload: request }).pipe(endpointWrite(queryKeys.host.invalidate))
  })
).pipe(Atom.setIdleTTL(0))
