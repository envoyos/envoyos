/**
 * Backup reports, and the credentials a restore left suspended.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { ResumableService } from "@envoyos/protocol/Recovery"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

/**
 * The backup service's receipts as one flat record of readings, which `recoveryReports` groups per repository.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const recoveryStatusAtom = previewQuery(
  EnvoyosApiClient.query("recovery", "status", { reactivityKeys: queryKeys.recovery.list, timeToLive: "1 minute" }),
  (preview, get) =>
    preview.list(previewView("backups"), get).pipe(
      Effect.map((rows) => Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)])))
    )
)

type Suspended = ReadonlyArray<{ readonly service: typeof ResumableService.Type; readonly suspended: number }>

// Preview's own restore leftovers, so resuming a service removes it from this tab only.
const previewSuspendedAtom = Atom.make<Suspended>([
  { service: "agent", suspended: 2 },
  { service: "program", suspended: 1 }
])
  .pipe(Atom.keepAlive)

/**
 * The services with credentials a restore suspended and no other way back, with how many records each holds. Empty
 * once every service is resumed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const suspendedCredentialsAtom = previewQuery(
  EnvoyosApiClient.query("recovery", "suspended", {
    reactivityKeys: queryKeys.recovery.list,
    timeToLive: "1 minute"
  }),
  (preview, get) => {
    const suspended = get(previewSuspendedAtom)

    return preview.list(previewView("backups"), get).pipe(Effect.map((rows) => rows.length ? suspended : []))
  }
)

/**
 * Resume every suspended credential of one service. `count` is the number the owner reviewed: the server fails
 * `Conflict` when it changed and `Missing` when none remain, and changes nothing in either case. Needs a fresh sign-in.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resumeCredentials = Atom.family((service: typeof ResumableService.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<number>()(
      Effect.fnUntraced(function*(count) {
        const client = yield* EnvoyosApiClient

        return yield* client.recovery.resume({ payload: { service, count } }).pipe(
          endpointWrite(queryKeys.recovery.invalidate)
        )
      })
    ),
    (count, _preview, get) =>
      Effect.gen(function*() {
        const rows = get(previewSuspendedAtom)
        const row = rows.find((item) => item.service === service)

        if (!row) return yield* new Missing()
        if (row.suspended !== count) return yield* new Conflict()

        get.set(previewSuspendedAtom, rows.filter((item) => item !== row))

        return { service, resumed: count }
      })
  ).pipe(Atom.setIdleTTL(0))
)
