import type { UserId } from "@envoyos/tide-domain/Ids"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as Workflow from "effect/workflow/Workflow"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { StoredMedia } from "./StoredMedia.ts"

/**
 * Copying one of the user's own posts' images to object storage, keyed by the user and the post: started when a
 * capture shows the post, run on the `ingest` group, carried through a restart. Its handler is `CopyOwnMediaLive`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CopyOwnMedia = Workflow.make("tide.CopyOwnMedia", {
  payload: { userId: Schema.String, post: XPost },
  idempotencyKey: ({ post, userId }) => `${userId}:${post.id}`
})

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CopyOwnMediaLive = CopyOwnMedia.toLayer(
  Effect.fnUntraced(function*({ post, userId }) {
    const media = yield* StoredMedia
    yield* Activity.make({ name: "copy", execute: Effect.asVoid(media.copyPost(userId as UserId, post)) })
  }, measuredWorkflow("CopyOwnMedia"))
)
