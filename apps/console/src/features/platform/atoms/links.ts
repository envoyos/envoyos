/**
 * One installation's connections to other apps: the links it holds and the links others hold to it, the owner's
 * changes to one link, and retries of a failed event delivery.
 * @stability unstable
 * @since 0.0.1
 */
import type { LinkChange } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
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

/**
 * Run one failed event delivery again. The key names the failed run, so a repeated submit never starts two runs. The
 * retried run leaves its subscription's failed list, so the change refreshes the platform reads and the run lists.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const retryDelivery = Atom.family((run: RunId) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.execution.retry({ params: { id: run }, payload: { key: "console:" + run } }).pipe(
        endpointWrite([...queryKeys.platform.invalidate, ...queryKeys.runs.invalidate])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
