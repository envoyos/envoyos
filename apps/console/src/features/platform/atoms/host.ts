/**
 * The application host's state, read from the host agent through the server.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { HostStatus, Request } from "@envoyos/protocol/Agent"
import { Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewWrite } from "../../../atoms/preview.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

const hostQuery = EnvoyosApiClient.query("installations", "agent", {
  reactivityKeys: queryKeys.host.list,
  timeToLive: "1 minute"
})

const running = (result: AsyncResult.AsyncResult<typeof HostStatus.Type | null, unknown>) =>
  Option.getOrUndefined(AsyncResult.value(result))?.history[0]?.phase === "running"

/**
 * The host report. It polls every 2 seconds while the latest host request runs and every 20 seconds otherwise, and
 * only while the page is visible. `offline` and `checkedAt` come from the server clock. `null` means this server has
 * no host agent. Host writes invalidate `queryKeys.host`.
 *
 * ```tsx
 * import { useAtomValue } from "@envoyos/react/Runtime"
 * import { hostStatusAtom } from "./features/platform/atoms/host.ts"
 *
 * const result = useAtomValue(hostStatusAtom)
 * ```
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const hostStatusAtom = hostQuery.pipe(
  refreshWhileVisible((result) => running(result) ? "2 seconds" : "20 seconds")
)

/**
 * The same report, polled every 2 seconds. Read it instead of `hostStatusAtom` while a screen waits for the host to
 * pick up a request it just queued, before the request shows in `history`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const hostRequestAtom = hostQuery.pipe(refreshWhileVisible(() => "2 seconds"))

/**
 * How long a screen waits, by the server clock, for the host to record a queued request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const hostPickupMillis = 90000

/**
 * Queue one request for the host agent, such as an install review, an app restart or a policy change. The result is
 * the request ID, which appears in the host report's `history` once the host picks it up. Preview has no host agent,
 * so a preview submit fails with `Unavailable`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const manageHost = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof Request.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.installations.submit({ payload }).pipe(endpointWrite(queryKeys.host.invalidate))
    })
  ),
  () => Effect.fail(new Unavailable({}))
)
