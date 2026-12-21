/**
 * OAuth connections: finalizing a one-use authorization into a sealed account.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { oauthProvider } from "@envoyos/protocol/Integrations"
import { Effect } from "effect"

import type { Principal } from "../Authority.ts"
import * as OAuth from "../providers/OAuth.ts"
import { adapters } from "../providers/Registry.ts"
import { save } from "./Save.ts"

/**
 * Finalizes a one-use authorization for the owner the stored flow names. A reconnect cannot replace a different
 * provider identity.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectOAuth = Effect.fn("Accounts.oauth")(
  function*(
    scope: Pick<Principal, "apps" | "trace">,
    callback: string,
    state: string,
    code?: string,
    provider: typeof oauthProvider.Type = "google"
  ) {
    const { flow, token, expires, scopes } = yield* OAuth.finish(callback, state, code, provider)

    // The owner verified recently when the flow started, and the one-use state expires after five minutes.
    return yield* save(
      { ...scope, owner: flow.owner, fresh: true },
      {
        provider,
        origin: adapters[provider].origin,
        label: flow.label,
        token,
        expires,
        scopes
      },
      flow.reconnect,
      flow.revision
    )
  }
)
