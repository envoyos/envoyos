/**
 * One installation's connections to other apps: the links it holds and the links others hold to it, and the owner's
 * changes to one link.
 * @stability unstable
 * @since 0.0.1
 */
import type { LinkChange } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The links one installation uses and the links other apps hold to it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const appLinksAtom = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.query("installations", "appLinks", {
    params: { id },
    reactivityKeys: queryKeys.platform.detail(id),
    timeToLive: "1 minute"
  })
)

/**
 * Revoke, confirm or switch the mode of one link, at the revision the owner saw. A link changes both apps' pages and
 * audits, so the change refreshes every platform read.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeAppLink = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.runtime.fn<{ readonly link: string; readonly change: typeof LinkChange.Type }>()(
    Effect.fnUntraced(function*({ link, change }) {
      const client = yield* EnvoyosApiClient

      return yield* client.installations.changeAppLink({ params: { id, link }, payload: change }).pipe(
        endpointWrite(queryKeys.platform.invalidate)
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
