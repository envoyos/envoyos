import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import { Ask } from "../../../../src/modules/ask/Ask.ts"
import { Conversations } from "../../../../src/modules/ask/Conversations.ts"
import { Models } from "../../../../src/platform/models/Models.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { testFeatures } from "../../../utils/TestFeatures.ts"

layer(testFeatures(Models.layerOff))("Ask without a key", (it) => {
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
        [["Ask isn't set up on this server yet."], "RUN_FINISHED", [
          ["user", [{ type: "text", text: "Hello?" }]],
          ["assistant", [{ type: "text", text: "Ask isn't set up on this server yet." }]]
        ]]
      )
    }))
})
