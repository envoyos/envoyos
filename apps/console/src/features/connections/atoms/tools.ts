/**
 * Connected tools: the operation catalogue, signed tool releases, and checking or running one call.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Invocation, PublishTools as publishPayload, SignedTools } from "@envoyos/protocol/Integrations"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { type ToolOperation, toolTitle } from "../model/toolOperation.ts"

/**
 * Every operation the connected providers offer.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const operationsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "operations", {
    query: {},
    reactivityKeys: queryKeys.tools.list,
    timeToLive: "5 minutes"
  }),
  (operations): ReadonlyArray<ToolOperation> =>
    operations.map((operation) => ({ ...operation, description: toolTitle(operation.description) }))
)

/**
 * The input and output JSON Schemas of one operation.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const toolSchemaAtom = Atom.family((name: string) =>
  EnvoyosApiClient.query("integrations", "describe", {
    params: { name },
    reactivityKeys: queryKeys.tools.detail(name),
    timeToLive: "5 minutes"
  })
)

/**
 * Signed tool releases, drafts first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const toolPackagesAtom = EnvoyosApiClient.query("integrations", "toolPackages", {
  reactivityKeys: queryKeys.tools.list,
  timeToLive: "1 minute"
})

/**
 * Stage a signed release for review. Activation is a separate step.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const proposeTools = EnvoyosApiClient.runtime.fn<typeof SignedTools.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.proposeTools({ payload }).pipe(
      endpointWrite(queryKeys.tools.list),
      Effect.asVoid
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Activate or retire one release. Keyed by release, so each card keeps its own pending state.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const publishTools = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<Omit<typeof publishPayload.Type, "id">>()(
    Effect.fnUntraced(function*(review) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.publishTools({ payload: { ...review, id } }).pipe(
        endpointWrite(queryKeys.tools.list),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Check a call against the binding's permissions and fields without contacting the provider. Keyed by binding.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const previewOperation = Atom.family((binding: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly app: string; readonly call: Omit<typeof Invocation.Type, "binding"> }>()(
    Effect.fnUntraced(function*({ app, call }) {
      const client = yield* EnvoyosApiClient

      return yield* Schema.decodeUnknownEffect(BindingId)(binding).pipe(
        Effect.flatMap((id) =>
          client.integrations.previewOperation({ params: { app }, payload: { ...call, binding: id } })
        ),
        endpointWrite([])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * The outcome of one call: its receipt and the data the operation projects.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ToolCall {
  readonly id: string
  readonly state: string
  readonly data: unknown
}

/**
 * Run one call through a binding. A write waits for the owner's approval in the request history. Keyed by binding;
 * a retry sends the same `key`, so the server answers with the first receipt.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const runTool = Atom.family((binding: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly app: string; readonly call: Omit<typeof Invocation.Type, "binding"> }>()(
    Effect.fnUntraced(function*({ app, call }) {
      const client = yield* EnvoyosApiClient
      const { receipt, data } = yield* Schema.decodeUnknownEffect(BindingId)(binding).pipe(
        Effect.flatMap((id) =>
          client.integrations.testOperation({ params: { app }, payload: { ...call, binding: id } })
        ),
        // A write waits for approval, so it joins the approval queue.
        endpointWrite([...queryKeys.executions.list, ...queryKeys.approvals.list])
      )
      const result: ToolCall = { id: receipt.id, state: receipt.state, data }

      return result
    })
  ).pipe(Atom.setIdleTTL(0))
)
