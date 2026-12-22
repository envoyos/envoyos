/**
 * The platform release the host installs, the owner's release changes, and the installed apps.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { ReleaseAction } from "@envoyos/protocol/Installation"
import { Effect, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

const live = EnvoyosApiClient.query("workspaceMaintenance", "installation", {
  reactivityKeys: queryKeys.settings.detail("installation"),
  timeToLive: "1 minute"
})

/**
 * The installed release, or null when the host does not manage updates. It polls every 5 seconds while a change is
 * pending, every minute while one is scheduled, and not at all otherwise, only while the page is visible.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const installationAtom = live.pipe(refreshWhileVisible((result) => {
  const status = Option.getOrUndefined(AsyncResult.value(result))
  if (status?.pending) return "5 seconds"

  return status?.scheduled ? "60 seconds" : undefined
}))

/**
 * Check, apply, schedule, cancel or roll back a release. Needs a fresh sign-in. The host picks the request up on its
 * next check, so the screen follows `installationAtom` while it is pending.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const requestRelease = EnvoyosApiClient.runtime.fn<typeof ReleaseAction.Type>()((payload) =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.workspaceMaintenance.requestChange({ payload }).pipe(
      endpointWrite(queryKeys.settings.changed("installation"))
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * The installed apps with their versions and health.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const installedAppsAtom = EnvoyosApiClient.query("installations", "list", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})
