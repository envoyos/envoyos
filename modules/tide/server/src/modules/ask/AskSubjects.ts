import type { Subject } from "@envoyos/tide-domain/ask/Conversation"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import type { UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Library } from "../library/Library.ts"
import { PostCards } from "../posts/PostCards.ts"
import { Screenshots } from "./Screenshots.ts"

/** The most posts of a subject's conversation Ask reads besides it. */
const THREAD_POSTS = 12

const UNSEEN = "I haven't seen this post yet. Send a screenshot or paste its text."
const UNREADABLE = "I couldn't read that screenshot. Paste the post's text instead."
const SPENT = "tide's models used today's budget. They come back at midnight UTC."

/**
 * What a subject came to: the post from X as the model reads it (with its author when known), or an answer in words.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SubjectReading =
  | { readonly _tag: "Read"; readonly text: string; readonly author: XUserId | null }
  | { readonly _tag: "Answer"; readonly words: string }

const wrap = (card: PostCard, role: string) =>
  `<x_post author="@${
    card.author?.handle ?? "unknown"
  }" id="${card.post.id}" role="${role}">\n${card.post.text}\n</x_post>`

/**
 * Reads what a conversation is about into text from X for the model, wrapped in `<x_post>`: a captured post with its
 * conversation, a link to one, a screenshot (read on Haiku) or pasted text. A post tide never captured is answered
 * honestly instead, and the server never fetches X.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AskSubjects extends Context.Service<AskSubjects, {
  readonly read: (userId: UserId, subject: Subject) => Effect.Effect<SubjectReading>
  /** The author of a subject's post, when tide captured it: the person the context adds. */
  readonly authorOf: (userId: UserId, subject: Subject | null) => Effect.Effect<XUserId | null>
}>()("@envoyos/tide-server/AskSubjects") {
  static readonly layer = Layer.effect(
    AskSubjects,
    Effect.gen(function*() {
      const library = yield* Library
      const cards = yield* PostCards
      const screenshots = yield* Screenshots

      const postIdOf = (subject: Subject | null): XPostId | null =>
        subject?._tag === "Post" ?
          subject.postId :
          subject?._tag === "Link" ?
          Option.getOrNull(postIdOfLink(subject.url)) :
          null

      const post = Effect.fnUntraced(function*(userId: UserId, postId: XPostId) {
        const thread = yield* library.thread(userId, postId).pipe(Effect.option)
        if (Option.isNone(thread)) return { _tag: "Answer", words: UNSEEN } as const
        const subject = thread.value.posts.find((card) => card.post.id === postId)
        if (subject === undefined) return { _tag: "Answer", words: UNSEEN } as const
        const others = thread.value.posts.filter((card) => card.post.id !== postId).slice(0, THREAD_POSTS)
        const text = [
          wrap(subject, "subject"),
          ...others.map((card) => wrap(card, "in the same conversation"))
        ].join("\n")
        return { _tag: "Read", text, author: subject.post.authorId } as const
      })

      const read = Effect.fn("AskSubjects.read")(function*(userId: UserId, subject: Subject) {
        switch (subject._tag) {
          case "Post":
          case "Link": {
            const postId = postIdOf(subject)
            return postId === null ? { _tag: "Answer", words: UNSEEN } as const : yield* post(userId, postId)
          }
          case "Text":
            return {
              _tag: "Read",
              text: `<x_post from="pasted">\n${subject.text}\n</x_post>`,
              author: null
            } as const
          case "Screenshot": {
            const outcome = yield* screenshots.read(userId, subject.mediaId).pipe(Effect.option)
            if (Option.isNone(outcome)) return { _tag: "Answer", words: UNREADABLE } as const
            if (outcome.value._tag === "Skipped") return { _tag: "Answer", words: SPENT } as const
            const shot = outcome.value.value
            const quoted = shot.quoted === undefined ? "" : `\n\nQuoting: ${shot.quoted}`
            return {
              _tag: "Read",
              text:
                `<x_post author="@${shot.authorHandle}" name="${shot.authorName}" from="screenshot">\n${shot.text}${quoted}\n</x_post>`,
              author: null
            } as const
          }
        }
      })

      const authorOf = Effect.fn("AskSubjects.authorOf")(function*(userId: UserId, subject: Subject | null) {
        const postId = postIdOf(subject)
        if (postId === null) return null
        const found = yield* cards.cards(userId, [postId])
        return found.get(postId)?.post.authorId ?? null
      })

      return AskSubjects.of({ read, authorOf })
    })
  )
}
