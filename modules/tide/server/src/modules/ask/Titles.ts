import type { ConversationId, UserId } from "@envoyos/tide-domain/Ids"
import type * as Prompt from "effect/ai/Prompt"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { ModelJobs } from "../ai/ModelJobs.ts"
import { Conversations } from "./Conversations.ts"

/**
 * What `askTitle` answers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const Title = Schema.Struct({
  title: Schema.String.annotate({ description: "A title of at most 6 words, in sentence case, no quotes." })
})

/**
 * `askTitle`'s request: the owner's first message, quoted as data.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const titlePrompt = (text: string): Prompt.RawInput => [
  {
    role: "system",
    content: "Name a conversation with an assistant for growing an X account, from its first message."
  },
  { role: "user", content: `<owner_message>\n${text}\n</owner_message>` }
]

/**
 * Names a new conversation after its owner's first message, on Haiku (`askTitle`), within the caps.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Titles extends Context.Service<Titles, {
  readonly name: (userId: UserId, conversationId: ConversationId, text: string) => Effect.Effect<void>
}>()("@envoyos/tide-server/Titles") {
  static readonly layer = Layer.effect(
    Titles,
    Effect.gen(function*() {
      const jobs = yield* ModelJobs
      const conversations = yield* Conversations

      const name = Effect.fn("Titles.name")(
        function*(userId: UserId, conversationId: ConversationId, text: string) {
          const outcome = yield* jobs.generate(userId, "askTitle", {
            schema: Title,
            prompt: titlePrompt(text)
          })
          if (outcome._tag === "Skipped") return
          yield* conversations.setTitle(userId, conversationId, outcome.value.title.trim().slice(0, 80))
        },
        // A conversation left untitled is named on its next turn.
        (effect) =>
          effect.pipe(Effect.catchTags({
            AiError: (error) => Effect.logWarning("Naming a conversation failed", error),
            ModelsOff: () => Effect.void
          }))
      )

      return Titles.of({ name })
    })
  )
}
