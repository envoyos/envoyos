/**
 * Preview fixtures for feature atoms, until preview serves its own API client (phase 13).
 * @stability unstable
 * @since 0.0.1
 */
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { type AsyncResult, Atom } from "effect/reactivity"

import type { Page } from "../features/shell/model/pages.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"
import type { View } from "../lib/routeView.ts"

/**
 * The simulated writes the preview world answers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PreviewAction =
  | "changeRule"
  | "inviteGuest"
  | "changeInstallation"
  | "simulateAccess"
  | "installationChange"
  | "setCapability"
  | "setSchedule"
  | "quota"
  | "changeRetention"
  | "retry"
  | "retryStep"
  | "confirmStep"
  | "cancelWorkflow"
  | "cancel"
  | "pause"
  | "resume"
  | "trigger"
  | "workerPolicy"
  | "drain"
  | "enable"
  | "approve"
  | "reject"
  | "read"
  | "readAll"
  | "test"
  | "reconnect"
  | "disconnect"
  | "saveToken"
  | "connectPosthog"
  | "connectWorkspace"
  | "connectGoogle"
  | "setupAccount"
  | "denySetup"
  | "assignBinding"
  | "runTool"
  | "discoverApi"
  | "authorizeApi"
  | "importOpenApi"
  | "proposeTools"
  | "publishTools"
  | "saveFlow"
  | "controlFlow"
  | "resumeTool"
  | "previewOperation"
  | "reviewOperation"
  | "decideOperation"
  | "discoverTargets"
  | "addWebhook"
  | "rotateWebhook"
  | "changeWebhook"
  | "unbind"
  | "revoke"
  | "unpublish"
  | "confirm"
  | "disableGuest"
  | "narrow"
  | "reset"
  | "remove"
  | "close"
  | "addConnection"
  | "updateConnection"
  | "testConnection"
  | "testModel"
  | "checkTelegram"
  | "testNotification"
  | "saveProfile"
  | "assignRole"
  | "consentMcp"
  | "revokeClient"
  | "stop"
  | "saveAgent"
  | "revokeAgent"
  | "pauseAgents"
  | "settle"
  | "inviteTelegram"
  | "disable"
  | "previewReplay"
  | "replay"
  | "redeliver"
  | "quiet"
  | "clear"
  | "budget"
  | "removeBudget"
  | "rebuild"

/**
 * One simulated write: the record fields in `row`, its id in `params`, and the operator's input in `value`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewChange {
  readonly row: DisplayRecord
  readonly params: { readonly id: string }
  readonly key: string
  readonly value: string
}

/**
 * Apply one simulated write to the preview world.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PreviewWrite = (input: PreviewChange, get: Atom.FnContext) => Effect.Effect<unknown, unknown>

/**
 * The preview world's reads and writes, keyed by the route view each fixture was written for.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewSource {
  readonly list: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<DisplayRecord>, unknown>
  readonly detail: (view: View, get: Atom.AtomContext) => Effect.Effect<ReadonlyArray<DisplayRecord>, unknown>
  readonly write: (action: PreviewAction) => PreviewWrite
}

/**
 * Set by `bind` in a preview registry, and never in a live one. Feature atoms read it to choose their fixture.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const previewSourceAtom = Atom.make<PreviewSource | undefined>(undefined).pipe(Atom.keepAlive)

// Preview failures stand for an unreachable service, so screens show the same copy as a live outage.
const unavailable = Effect.mapError(() => new Unavailable({}))

/**
 * A query that reads `live` in a live registry and `fixture` in a preview registry. The live atom is never built in
 * preview, so preview makes no API request. Refresh reaches whichever one the registry built.
 *
 * ```ts
 * import { EnvoyosApiClient } from "@envoyos/client/Atoms"
 * import { queryKeys } from "@envoyos/client/QueryKeys"
 * import { Effect } from "effect"
 * import { previewQuery } from "./atoms/preview.ts"
 *
 * export const statusAtom = previewQuery(
 *   EnvoyosApiClient.query("system", "status", { reactivityKeys: queryKeys.platform.list, timeToLive: "1 minute" }),
 *   (preview, get) => preview.list(previewView("deployments"), get).pipe(Effect.map(toStatus))
 * )
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function previewQuery<A, E>(
  live: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  fixture: (preview: PreviewSource, get: Atom.AtomContext) => Effect.Effect<A, unknown>
): Atom.Atom<AsyncResult.AsyncResult<A, E | Unavailable>> {
  const simulated = Atom.make((get) => {
    const preview = get(previewSourceAtom)

    return preview ? fixture(preview, get).pipe(unavailable) : Effect.never
  })

  return Atom.readable(
    (get): AsyncResult.AsyncResult<A, E | Unavailable> => get(previewSourceAtom) ? get(simulated) : get(live),
    (refresh) => {
      refresh(live)
      refresh(simulated)
    }
  )
}

// A fixture that refuses its input fails with `Invalid`, as the API would. Any other failure stands for an outage.
const refusedOrUnavailable = Effect.mapError((error: unknown) => error instanceof Invalid ? error : new Unavailable({}))

/**
 * A write that runs `live` in a live registry and `fixture` in a preview registry. Wrap the per-record mutation, so
 * each family entry keeps its own pending state in both modes.
 *
 * ```ts
 * export const retryRun = Atom.family((id: string) =>
 *   previewWrite(
 *     EnvoyosApiClient.runtime.fn<RetryInput>()((input) => retry(id, input)),
 *     (input, preview, get) => preview.write("retry")({ row: { id }, params: { id }, key: "", value: "" }, get)
 *   ).pipe(Atom.setIdleTTL(0))
 * )
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function previewWrite<I, A, E>(
  live: Atom.AtomResultFn<I, A, E>,
  fixture: (input: I, preview: PreviewSource, get: Atom.FnContext) => Effect.Effect<A, unknown>
): Atom.AtomResultFn<I, A, E | Invalid | Unavailable> {
  return Atom.fn<I>()((input, get): Effect.Effect<A, E | Invalid | Unavailable> => {
    const preview = get(previewSourceAtom)

    return preview ? fixture(input, preview, get).pipe(refusedOrUnavailable) : get.setResult(live, input)
  })
}

/**
 * The page size of each preview fixture that pages with a cursor. A full page stands for a following one.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const previewPageSizes: Partial<Record<Page, number>> = {
  activity: 100,
  events: 100,
  audit: 50,
  inbox: 50,
  devices: 50,
  guests: 50,
  credentials: 50,
  shares: 50,
  sessions: 50
}

/**
 * The route view a preview fixture reads for one page.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function previewView(page: View["page"], id = ""): View {
  return { page, id, before: "", mode: "all", since: "1h" }
}
