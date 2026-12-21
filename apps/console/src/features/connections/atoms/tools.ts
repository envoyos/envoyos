/**
 * Connected tools: the operation catalogue, signed tool releases, and checking or running one call.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { invocation, publishTools as publishPayload, signedTools } from "@envoyos/protocol/Integrations"
import { Preview } from "@envoyos/sdk/Connections"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { ToolOperation } from "../model/toolOperation.ts"
import { executionsAtom } from "./approvals.ts"
import { previewChange, previewRows } from "./previewFixtures.ts"

const decodeOperations = previewRows(ToolOperation)

const decodePreview = Schema.decodeUnknownEffect(Preview)

const decodeCall = Schema.decodeUnknownEffect(Schema.Struct({
  receipt: Schema.Struct({ state: Schema.String }),
  data: Schema.Unknown
}))

/**
 * Every operation the connected providers offer.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const operationsAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("integrations", "operations", {
      query: {},
      reactivityKeys: queryKeys.tools.list,
      timeToLive: "5 minutes"
    }),
    (operations): ReadonlyArray<ToolOperation> => operations
  ),
  (preview, get) => preview.list(previewView("integrations"), get).pipe(Effect.flatMap(decodeOperations))
)

/**
 * The input and output JSON Schemas of one operation. Preview reads its own from `operator.toolPreview`.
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
 * Signed tool releases, drafts first. Preview reads its own from `operator.toolPreview`.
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
export const proposeTools = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof signedTools.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.proposeTools({ payload }).pipe(
        endpointWrite(queryKeys.tools.list),
        Effect.asVoid
      )
    })
  ),
  (payload, preview, get) =>
    preview.write("proposeTools")({ row: {}, params: { id: "" }, key: "", value: JSON.stringify(payload) }, get).pipe(
      Effect.asVoid
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Activate or retire one release. Keyed by release, so each card keeps its own pending state.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const publishTools = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<Omit<typeof publishPayload.Type, "id">>()(
      Effect.fnUntraced(function*(review) {
        const client = yield* EnvoyosApiClient

        return yield* client.integrations.publishTools({ payload: { ...review, id } }).pipe(
          endpointWrite(queryKeys.tools.list),
          Effect.asVoid
        )
      })
    ),
    (review, preview, get) => previewChange(preview, get, "publishTools", { ...review, id }).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Check a call against the binding's permissions and fields without contacting the provider. Keyed by binding.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const previewOperation = Atom.family((binding: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly app: string; readonly call: Omit<typeof invocation.Type, "binding"> }>()(
      Effect.fnUntraced(function*({ app, call }) {
        const client = yield* EnvoyosApiClient

        return yield* Schema.decodeUnknownEffect(BindingId)(binding).pipe(
          Effect.flatMap((id) =>
            client.integrations.previewOperation({ params: { app }, payload: { ...call, binding: id } })
          ),
          endpointWrite([])
        )
      })
    ),
    ({ app, call }, preview, get) =>
      previewChange(preview, get, "previewOperation", { ...call, app, binding }).pipe(Effect.flatMap(decodePreview))
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * The outcome of one call: its receipt state and the data the operation projects.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ToolCall {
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
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly app: string; readonly call: Omit<typeof invocation.Type, "binding"> }>()(
      Effect.fnUntraced(function*({ app, call }) {
        const client = yield* EnvoyosApiClient
        const { receipt, data } = yield* Schema.decodeUnknownEffect(BindingId)(binding).pipe(
          Effect.flatMap((id) =>
            client.integrations.testOperation({ params: { app }, payload: { ...call, binding: id } })
          ),
          endpointWrite(queryKeys.executions.list)
        )
        const result: ToolCall = { state: receipt.state, data }

        return result
      })
    ),
    ({ app, call }, preview, get) =>
      previewChange(preview, get, "runTool", { ...call, app, binding }, [executionsAtom]).pipe(
        Effect.flatMap(decodeCall),
        Effect.map(({ receipt, data }): ToolCall => ({ state: receipt.state, data }))
      )
  ).pipe(Atom.setIdleTTL(0))
)
