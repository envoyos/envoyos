/**
 * The writes behind the "Confirm it's you" dialog, for the endpoints of one origin.
 * @stability unstable
 * @since 0.0.1
 */
import type { identityConfirm, systemConfirm } from "@envoyos/api/Confirm"
import { Effect } from "effect"
import type { HttpClient } from "effect/http"
import { Atom } from "effect/reactivity"

import * as Endpoint from "./Endpoint.ts"
import { credentialsAtom } from "./Passkeys.ts"

/**
 * Confirm the owner with a password, or with a passkey from the browser's own prompt. A wrong one fails with
 * `Invalid`. `runtime` sends to the origin that serves `group`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const confirmAtoms = (
  runtime: Atom.AtomRuntime<HttpClient.HttpClient>,
  group: typeof systemConfirm | typeof identityConfirm
) => {
  const { "confirm-begin": begin, confirm } = Endpoint.group(group, { baseUrl: "" })

  return {
    passwordAtom: runtime.fn<string>()((password) => confirm({ payload: { password } }).pipe(Endpoint.declared)).pipe(
      Atom.setIdleTTL(0)
    ),
    passkeyAtom: runtime.fn<void>()(Effect.fnUntraced(function*(_, get) {
      const { challenge, options } = yield* begin({ payload: {} })
      const credential = yield* get(credentialsAtom).get(options)

      return yield* confirm({ payload: { challenge, credential } })
    }, Endpoint.declared)).pipe(Atom.setIdleTTL(0))
  }
}

/**
 * What `confirmAtoms` builds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ConfirmAtoms = ReturnType<typeof confirmAtoms>
