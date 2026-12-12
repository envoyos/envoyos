import { KeptAngle } from "@envoyos/tide-domain/api/AskApi"
import { draftOfAngle } from "@envoyos/tide-domain/ask/Angles"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import { type Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, ConversationId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import { type Draft, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { answersPost } from "@envoyos/tide-domain/suggestions/Kinds"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Suggestions } from "../suggestions/Suggestions.ts"
import { Conversations } from "./Conversations.ts"

const OWNER = { kind: "owner" } as const

// X's composer, opened with the text: a reply to the post, or a quote of it.
const intentUrl = (draft: Draft, target: XPostId | null) => {
  const url = new URL("https://x.com/intent/post")
  url.searchParams.set("text", textOf(draft))
  if (target !== null && draft.kind === "reply") url.searchParams.set("in_reply_to", target)
  if (target !== null && draft.kind === "quote") url.searchParams.set("url", `https://x.com/i/status/${target}`)
  return url.toString()
}

/**
 * Ask's angles kept: Use and Keep write the angle (read from the stored tool call, never from the client's text; the
 * owner's own version when they edited it) as a kept suggestion of the owner's, tied to its conversation, so Home
 * shows it and matching closes it once the post is captured. Use also answers X's intent link.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AskAngles extends Context.Service<AskAngles, {
  readonly keep: (
    userId: UserId,
    conversationId: ConversationId,
    angleId: string,
    options: { readonly open: boolean; readonly edited?: Draft | undefined; readonly account?: AccountId | undefined }
  ) => Effect.Effect<KeptAngle, NotFound | Conflict | InvalidRequest>
}>()("@envoyos/tide-server/AskAngles") {
  static readonly layer = Layer.effect(
    AskAngles,
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const suggestions = yield* Suggestions

      const keep = Effect.fn("AskAngles.keep")(function*(
        userId: UserId,
        conversationId: ConversationId,
        angleId: string,
        options: {
          readonly open: boolean
          readonly edited?: Draft | undefined
          readonly account?: AccountId | undefined
        }
      ) {
        const thread = yield* conversations.thread(userId, conversationId)
        const angle = thread.messages.flatMap((message) => message.parts)
          .flatMap((part) => part.type === "angles" ? part.angles : [])
          .find((each) => each.id === angleId)
        if (angle === undefined) return yield* new NotFound({ resource: "angle", id: angleId })
        const account = options.account ?? thread.conversation.accountId
        if (account === null) return yield* new InvalidRequest({ field: "account", problem: "missing" })

        const subject = thread.conversation.subject
        const target = subject?._tag === "Post"
          ? subject.postId
          : subject?._tag === "Link"
          ? Option.getOrNull(postIdOfLink(subject.url))
          : null
        const draft = options.edited ?? draftOfAngle(angle)
        // A reply or quote needs the captured post it answers.
        if (answersPost(draft.kind) && target === null) {
          return yield* new InvalidRequest({ field: "angle", problem: "notAllowed" })
        }

        const { suggestion } = yield* suggestions.create(
          userId,
          OWNER,
          {
            account,
            kind: draft.kind,
            draft,
            why: angle.why,
            ...(answersPost(draft.kind) && target !== null ? { targetPostId: target } : {}),
            ...(thread.conversation.intent === "repurpose" && target !== null
              ? { links: [{ type: "repurposes" as const, id: target }] }
              : {})
          },
          { dryRun: false, conversationId }
        )
        const kept = yield* suggestions.keep(userId, OWNER, suggestion.id).pipe(
          Effect.catchTag("NotFound", Effect.die)
        )
        return new KeptAngle({ suggestion: kept, intentUrl: options.open ? intentUrl(draft, target) : null })
      })

      return AskAngles.of({ keep })
    })
  )
}
