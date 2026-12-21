/**
 * The platform release the host installs, the owner's release changes, and the installed apps.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { installation, type releaseAction } from "@envoyos/protocol/Installation"
import { Effect, Option, Schema } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

const decodeInstallation = Schema.decodeUnknownEffect(Schema.NullOr(installation))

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
export const installationAtom = previewQuery(
  live,
  (preview, get) =>
    preview.list(previewView("updates"), get).pipe(Effect.flatMap((rows) => decodeInstallation(rows[0] ?? null)))
).pipe(refreshWhileVisible((result) => {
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
export const requestRelease = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof releaseAction.Type>()((payload) =>
    Effect.gen(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.requestChange({ payload }).pipe(
        endpointWrite(queryKeys.settings.changed("installation"))
      )
    })
  ),
  (payload, preview, get) =>
    preview.write("installationChange")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.andThen(() => {
        get.refresh(installationAtom)

        return get.result(installationAtom)
      }),
      Effect.flatMap(Schema.decodeUnknownEffect(installation))
    )
).pipe(Atom.setIdleTTL(0))

const decodeInstalled = Schema.decodeUnknownOption(Installed)

/**
 * The installed apps with their versions and health.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const installedAppsAtom = previewQuery(
  EnvoyosApiClient.query("installations", "list", { reactivityKeys: queryKeys.platform.list, timeToLive: "1 minute" }),
  (preview, get) =>
    preview.list(previewView("applications"), get).pipe(
      Effect.map((rows) => rows.flatMap((row) => Option.toArray(decodeInstalled(row.installation))))
    )
)
