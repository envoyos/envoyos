import type { AccountId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Workflow from "effect/workflow/Workflow"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { ReplyWindows } from "./ReplyWindows.ts"

/**
 * One window judged, drafted and pinged, keyed by its account and post so it never runs twice.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const OpenReplyWindow = Workflow.make("tide.OpenReplyWindow", {
  payload: { userId: Schema.String, accountId: Schema.String, postId: Schema.String },
  idempotencyKey: ({ accountId, postId, userId }) => `${userId}:${accountId}:${postId}`
})

/**
 * `OpenReplyWindow`'s handler.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const OpenReplyWindowLive = OpenReplyWindow.toLayer(
  Effect.fnUntraced(function*({ accountId, postId, userId }) {
    yield* (yield* ReplyWindows).open(userId as UserId, accountId as AccountId, postId as XPostId)
  }, measuredWorkflow("OpenReplyWindow"))
)
