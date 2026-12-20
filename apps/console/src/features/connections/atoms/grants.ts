/**
 * Credentials stay inside short-lived mutation atoms. Access updates refresh the account and app lists.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import {
  authorize,
  bind,
  consentOrigins,
  controlFlow,
  decision,
  invocation,
  posthog,
  publishTools,
  saveFlow,
  signedTools,
  tokenConnection
} from "@envoyos/protocol/Integrations"
import { importApi } from "@envoyos/protocol/OpenApi"
import { apiSignIn, discovery } from "@envoyos/protocol/OpenApiOAuth"
import { signingKey, webhookRegistration } from "@envoyos/protocol/Webhooks"
import { BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import type { Operation } from "../../../atoms/operation.ts"
import { consentUrl } from "../model/consentUrl.ts"

const discoverApi = EnvoyosApiClient.mutation("integrations", "discoverApi").pipe(Atom.setIdleTTL(0))
const authorizeApi = EnvoyosApiClient.mutation("integrations", "authorizeApi").pipe(Atom.setIdleTTL(0))
const importTools = EnvoyosApiClient.mutation("integrations", "importOpenApi").pipe(Atom.setIdleTTL(0))
const propose = EnvoyosApiClient.mutation("integrations", "proposeTools").pipe(Atom.setIdleTTL(0))
const publish = EnvoyosApiClient.mutation("integrations", "publishTools")
const createFlow = EnvoyosApiClient.mutation("integrations", "saveFlow")
const updateFlow = EnvoyosApiClient.mutation("integrations", "controlFlow")
const token = EnvoyosApiClient.mutation("integrations", "token").pipe(Atom.setIdleTTL(0))
const hog = EnvoyosApiClient.mutation("integrations", "posthog").pipe(Atom.setIdleTTL(0))
const google = EnvoyosApiClient.mutation("integrations", "oauth")
const workspace = EnvoyosApiClient.mutation("integrations", "workspace")
const setup = EnvoyosApiClient.mutation("integrations", "setupAccount")
const deny = EnvoyosApiClient.mutation("integrations", "denySetup")
const assign = EnvoyosApiClient.mutation("integrations", "assign")
const discover = EnvoyosApiClient.mutation("integrations", "targets")
const run = EnvoyosApiClient.mutation("integrations", "testOperation").pipe(Atom.setIdleTTL(0))
const resume = EnvoyosApiClient.mutation("integrations", "resumeOperation").pipe(Atom.setIdleTTL(0))
const resumed = Schema.Struct({ receipt: ReceiptId, binding: BindingId })
const preview = EnvoyosApiClient.mutation("integrations", "previewOperation").pipe(Atom.setIdleTTL(0))
const review = EnvoyosApiClient.mutation("integrations", "review").pipe(Atom.setIdleTTL(0))
const decide = EnvoyosApiClient.mutation("integrations", "decide")
const register = EnvoyosApiClient.mutation("webhooks", "create").pipe(Atom.setIdleTTL(0))
const rotate = EnvoyosApiClient.mutation("webhooks", "rotate").pipe(Atom.setIdleTTL(0))
const configure = EnvoyosApiClient.mutation("webhooks", "configure")

/** @internal */
export const grantCommands = {
  discoverApi: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(discovery)(row)
    return yield* get.setResult(discoverApi, { payload })
  }),
  authorizeApi: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(apiSignIn)(row)
    const result = yield* get.setResult(authorizeApi, { payload })

    return yield* consentUrl(result.url, "reconnect" in payload ? undefined : String(row.reviewed ?? ""))
  }),
  importOpenApi: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(importApi)(row)
    return yield* get.setResult(importTools, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  proposeTools: Effect.fnUntraced(function*({ value }, get) {
    const payload = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(signedTools), {
      onExcessProperty: "error"
    })(value)
    return yield* get.setResult(propose, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  publishTools: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(publishTools)(row)
    return yield* get.setResult(publish, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  saveFlow: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(saveFlow)(row)
    return yield* get.setResult(createFlow, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  controlFlow: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(controlFlow)(row)
    return yield* get.setResult(updateFlow, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  saveToken: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(tokenConnection)(row)
    return yield* get.setResult(token, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  connectPosthog: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(posthog)(row)
    return yield* get.setResult(hog, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  connectWorkspace: (_, get) => get.setResult(workspace, { reactivityKeys: queryKeys.connections.invalidate }),
  connectGoogle: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(authorize)(row)
    const result = yield* get.setResult(google, { payload })

    return yield* consentUrl(result.url, consentOrigins[payload.provider ?? "google"])
  }),
  discoverTargets: ({ row, params }, get) =>
    get.setResult(discover, {
      params,
      payload: { kind: String(row.kind), ...(typeof row.cursor === "string" && { cursor: row.cursor }) }
    }),
  setupAccount: ({ row }, get) =>
    get.setResult(setup, {
      reactivityKeys: [...queryKeys.connections.invalidate, ...queryKeys.platform.invalidate],
      payload: {
        app: String(row.app),
        request: row.status ? { status: String(row.status) } : { setup: String(row.slot) }
      }
    }),
  denySetup: ({ params }, get) =>
    get.setResult(deny, {
      params,
      reactivityKeys: [...queryKeys.connections.invalidate, ...queryKeys.platform.invalidate]
    }),
  assignBinding: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(bind)(row)
    return yield* get.setResult(assign, { payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  runTool: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(invocation)(row)
    return yield* get.setResult(run, {
      params: { app: String(row.app) },
      payload,
      reactivityKeys: queryKeys.connections.invalidate
    })
  }),
  resumeTool: ({ row }, get) =>
    Effect.flatMap(
      Schema.decodeUnknownEffect(resumed)({ receipt: row.id, binding: row.binding }),
      (payload) =>
        get.setResult(resume, {
          params: { app: String(row.app) },
          payload,
          reactivityKeys: queryKeys.connections.invalidate
        })
    ),
  previewOperation: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(invocation)(row)
    return yield* get.setResult(preview, { params: { app: String(row.app) }, payload })
  }),
  reviewOperation: ({ params }, get) => get.setResult(review, { params }),
  decideOperation: Effect.fnUntraced(function*({ row, params }, get) {
    const payload = yield* Schema.decodeUnknownEffect(decision)(row)
    return yield* get.setResult(decide, { params, payload, reactivityKeys: queryKeys.connections.invalidate })
  }),
  addWebhook: Effect.fnUntraced(function*({ row }, get) {
    const payload = yield* Schema.decodeUnknownEffect(webhookRegistration)(row)
    return yield* get.setResult(register, { payload, reactivityKeys: queryKeys.webhooks.invalidate })
  }),
  rotateWebhook: Effect.fnUntraced(function*({ row, params }, get) {
    const key = yield* Schema.decodeUnknownEffect(signingKey)(row.key)
    return yield* get.setResult(rotate, { params, payload: { key }, reactivityKeys: queryKeys.webhooks.invalidate })
  }),
  changeWebhook: ({ row, params }, get) =>
    get.setResult(configure, {
      params,
      payload: { enabled: !row.enabled },
      reactivityKeys: queryKeys.webhooks.invalidate
    })
} satisfies Record<string, Operation>
