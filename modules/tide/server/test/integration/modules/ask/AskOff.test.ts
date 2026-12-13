import { assert, layer } from "@effect/vitest"
import { XPostId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import { Ask } from "../../../../src/modules/ask/Ask.ts"
import { Conversations } from "../../../../src/modules/ask/Conversations.ts"
import { Models } from "../../../../src/platform/models/Models.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { testFeatures } from "../../../utils/TestFeatures.ts"

layer(testFeatures(Models.layerOff))("Ask without a key", (it) => {
  it.effect("filters X history before pagination and resumes only the requested post", () =>
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const { user } = yield* ownerFixture
      const web = yield* conversations.start(user.id, { surface: "web" })
      const post = XPostId.make("42")
      const x = yield* conversations.start(user.id, { surface: "extension", subject: { _tag: "Post", postId: post } })
      yield* conversations.start(user.id, {
        surface: "extension",
        subject: { _tag: "Post", postId: XPostId.make("43") }
      })
      assert.equal((yield* conversations.list(user.id, { source: "outsideX", pageSize: 1 })).items[0]?.id, web.id)
      assert.equal((yield* conversations.list(user.id, { source: "extension", post, pageSize: 1 })).items[0]?.id, x.id)
    }))

  it.effect("answers that Ask isn't set up, and keeps the exchange", () =>
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const { user } = yield* ownerFixture
      const conversation = yield* conversations.start(user.id, { surface: "web" })

      const events = yield* Stream.runCollect(
        yield* (yield* Ask).run(user.id, {
          threadId: conversation.id,
          runId: "run-off",
          messages: [{ id: "m1", role: "user", content: "Hello?" }],
          tools: [],
          context: []
        })
      )
      const thread = yield* conversations.thread(user.id, conversation.id)

      assert.deepStrictEqual(
        [
          events.flatMap((event) => event.type === "TEXT_MESSAGE_CONTENT" ? [event.delta] : []),
          events.at(-1)?.type,
          thread.messages.map((message) => [message.role, message.parts])
        ],
        [["To use Ask, open Settings → AI usage and set up Drafting."], "RUN_FINISHED", [
          ["user", [{ type: "text", text: "Hello?" }]],
          ["assistant", [{ type: "text", text: "To use Ask, open Settings → AI usage and set up Drafting." }]]
        ]]
      )
    }))
})
