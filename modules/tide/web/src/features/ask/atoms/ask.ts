// Ask tide: past conversations, one read whole, a turn run over AG-UI, angles kept and screenshots uploaded. Each
// change names the keys it refreshes.
import type { Subject } from "@envoyos/tide-domain/ask/Conversation"
import type { AccountId, ConversationId } from "@envoyos/tide-domain/Ids"
import type { Draft } from "@envoyos/tide-domain/suggestions/Draft"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import * as Stream from "effect/Stream"
import {
  liveReactivityKey,
  modelsReactivityKey,
  suggestionsReactivityKey,
  TideApiClient
} from "../../../lib/api/client.ts"
import { pageOfKey, pagesFamily } from "../../../lib/paging.ts"

/** Conversations: the list of past asks, which every turn renames or moves up. */
export const askReactivityKey = "ask"

const conversationsPageAtom = Atom.family((key: string) => {
  const { query, token } = pageOfKey(key)
  return TideApiClient.query("ask", "conversations", {
    query: {
      pageSize: 30,
      ...(query === "outsideX" || query === "extension" ? { source: query } : {}),
      ...(token ? { pageToken: token } : {})
    },
    reactivityKeys: [askReactivityKey, liveReactivityKey]
  })
})

/** Past conversations, newest first, page by page, for `usePaged` by origin. */
export const conversationsAtom = { page: conversationsPageAtom, pages: pagesFamily(conversationsPageAtom) }

/** A conversation with every message, read once when it opens; a run then adds to it as it streams. */
export const threadAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(id: ConversationId) {
    const client = yield* TideApiClient
    return yield* client.ask.thread({ params: { id } })
  })
)

/** Starts a conversation on the web, about a subject and for an account when given. */
export const startAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(
    input: { readonly account?: AccountId; readonly subject?: Subject; readonly intent?: "repurpose" }
  ) {
    const client = yield* TideApiClient
    return yield* client.ask.start({ payload: { surface: "web", ...input } })
  }),
  { reactivityKeys: [askReactivityKey] }
)

export const deleteAtom = Atom.family((_id: ConversationId) => TideApiClient.mutation("ask", "delete"))

export const cancelRunAtom = TideApiClient.mutation("ask", "cancel")

/** Keeps one angle as a suggestion (with `open`, X's link to post it; with `edited`, the owner's version). */
export const keepAngleAtom = Atom.family((_angle: string) =>
  TideApiClient.runtime.fn(
    Effect.fnUntraced(function*(input: {
      readonly conversation: ConversationId
      readonly angle: string
      readonly open: boolean
      readonly edited?: Draft
      readonly account?: AccountId
    }) {
      const client = yield* TideApiClient
      return yield* client.ask.keepAngle({
        params: { id: input.conversation, angleId: input.angle },
        payload: {
          open: input.open,
          ...(input.edited === undefined ? {} : { edited: input.edited }),
          ...(input.account === undefined ? {} : { account: input.account })
        }
      })
    }),
    { reactivityKeys: [suggestionsReactivityKey] }
  )
)

/**
 * One turn over AG-UI: posts the input, then hands each event of its stream to `onEvent` until the run ends. Fails
 * before the stream opens when the server refuses the turn (`BadRequest` for a second one while one runs).
 */
export const runAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(run: {
    readonly input: AgUiSchema.RunAgentInput
    readonly onEvent: (event: AgUiSchema.Event) => void
  }) {
    const client = yield* TideApiClient
    const response = yield* client.ask.run({ payload: run.input })
    yield* Stream.runForEach(response.body, (event) => Effect.sync(() => run.onEvent(event)))
  }),
  { reactivityKeys: [askReactivityKey, modelsReactivityKey] }
)

/** The storage refused a screenshot, or the connection dropped while it went. */
export class UploadFailed extends Data.TaggedError("UploadFailed")<{ readonly status: number }> {}

/** Uploads a screenshot for a subject: a signed URL from the server, the file straight to storage, then confirmed. */
export const uploadScreenshotAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(file: File) {
    const client = yield* TideApiClient
    const contentType = file.type as "image/png" | "image/jpeg" | "image/webp"
    const upload = yield* client.ask.uploadScreenshot({ payload: { contentType, bytes: file.size } })
    yield* Effect.callback<void, UploadFailed>((resume) => {
      const request = new XMLHttpRequest()
      request.open("PUT", upload.url)
      request.setRequestHeader("Content-Type", contentType)
      request.onload = () =>
        resume(
          request.status >= 200 && request.status < 300
            ? Effect.void
            : Effect.fail(new UploadFailed({ status: request.status }))
        )
      request.onerror = () => resume(Effect.fail(new UploadFailed({ status: 0 })))
      request.send(file)
      return Effect.sync(() => request.abort())
    })
    yield* client.ask.confirmScreenshot({ params: { mediaId: upload.mediaId } })
    return upload.mediaId
  })
)
