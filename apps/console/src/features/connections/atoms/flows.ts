/**
 * Saved tool workflows: the list, the calls a new workflow can reuse, and the writes on one workflow.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { controlFlow as controlPayload, saveFlow as savePayload } from "@envoyos/protocol/Integrations"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewWrite } from "../../../atoms/preview.ts"
import type { Execution } from "../model/toolOperation.ts"
import { executionsAtom } from "./approvals.ts"
import { previewChange } from "./previewFixtures.ts"

/**
 * Saved workflows with their recent runs. Preview reads its own from `operator.toolPreview`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const flowsAtom = EnvoyosApiClient.query("integrations", "flows", {
  reactivityKeys: queryKeys.flows.list,
  timeToLive: "1 minute"
})

/**
 * The stored input of one call a workflow step reuses. Read only while its step is on screen. Preview reads its own
 * from `operator.toolPreview`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const flowInputAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("integrations", "flowInput", { params: { id } }).pipe(Atom.setIdleTTL(0))
)

/**
 * The completed owner calls a workflow can reuse, newest first. Keyed by app: a workflow runs for one app, so once
 * its first step is chosen, only that app's calls qualify. The empty key lists every app.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const flowReceiptsAtom = Atom.family((app: string) =>
  Atom.mapResult(
    executionsAtom,
    (executions): ReadonlyArray<Execution> =>
      executions.filter((execution) =>
        execution.source === "owner" && execution.state === "completed" && (app === "" || execution.app === app)
      )
  )
)

/**
 * Save a new workflow from reviewed calls.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const saveFlow = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof savePayload.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.saveFlow({ payload }).pipe(endpointWrite(queryKeys.flows.list), Effect.asVoid)
    })
  ),
  (payload, preview, get) => previewChange(preview, get, "saveFlow", payload).pipe(Effect.asVoid)
).pipe(Atom.setIdleTTL(0))

/**
 * Run, pause, enable or delete one workflow. A run records new calls, so the history changes too.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const controlFlow = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<Omit<typeof controlPayload.Type, "id">>()(
      Effect.fnUntraced(function*(control) {
        const client = yield* EnvoyosApiClient

        return yield* client.integrations.controlFlow({ payload: { ...control, id } }).pipe(
          endpointWrite([...queryKeys.flows.changed(id), ...queryKeys.executions.list]),
          Effect.asVoid
        )
      })
    ),
    (control, preview, get) =>
      previewChange(preview, get, "controlFlow", { ...control, id }, [executionsAtom]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)
