import { TideApi } from "@envoyos/tide-domain/Api"
import * as AgUiServer from "effect/ai/AgUiServer"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Ask } from "./Ask.ts"
import { AskAngles } from "./AskAngles.ts"
import { Conversations } from "./Conversations.ts"
import { DraftCheck } from "./DraftCheck.ts"
import { Screenshots } from "./Screenshots.ts"

/**
 * Ask tide for a session or the paired extension: conversations read with `read`; turns, angles kept, screenshots and
 * draft checks with `ask`.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const AskHandlers = HttpApiBuilder.group(
  TideApi,
  "ask",
  Effect.fn(function*(handlers) {
    const ask = yield* Ask
    const conversations = yield* Conversations
    const angles = yield* AskAngles
    const screenshots = yield* Screenshots
    const drafts = yield* DraftCheck

    return handlers.handleAll({
      conversations: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* conversations.list(user.id, query)
      }),
      start: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("ask")
        return yield* conversations.start(user.id, payload)
      }),
      thread: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* conversations.thread(user.id, params.id)
      }),
      delete: Effect.fn(function*({ params }) {
        const user = yield* requireScope("ask")
        yield* conversations.delete(user.id, params.id)
      }),
      run: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("ask")
        const events = yield* ask.run(user.id, payload)
        return yield* AgUiServer.handler(() => events)({ payload })
      }),
      cancel: Effect.fn(function*({ params }) {
        const user = yield* requireScope("ask")
        yield* ask.cancel(user.id, params.id)
      }),
      keepAngle: Effect.fn(function*({ params, payload }) {
        const user = yield* requireScope("ask")
        return yield* angles.keep(user.id, params.id, params.angleId, payload)
      }),
      uploadScreenshot: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("ask")
        return yield* screenshots.upload(user.id, payload)
      }),
      confirmScreenshot: Effect.fn(function*({ params }) {
        const user = yield* requireScope("ask")
        yield* screenshots.confirm(user.id, params.mediaId)
      }),
      check: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("ask")
        return yield* drafts.check(user.id, payload).pipe(
          Effect.catchTag("AiError", (error) => Effect.as(Effect.logWarning("A draft check failed", error), []))
        )
      })
    })
  })
)
