import { assert, describe, layer } from "@effect/vitest"
import * as ChatTest from "effect/chat/ChatTest"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { DriftAlerts } from "../../../../src/modules/alerts/DriftAlerts.ts"
import { TriageDrift } from "../../../../src/modules/alerts/DriftTriage.ts"
import { responseRecord } from "../../../fixtures/Captures.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const KEY = "xChanged:TweetDetail:1970-01-01"
// A day later: its own alert, so its model calls are counted apart from the first test's.
const NEXT_KEY = "xChanged:TweetDetail:1970-01-02"
const MOVED = "The tweet moved under a new result wrapper"

layer(TestFeatures)("DriftTriage", (it) => {
  // A linked user whose TweetDetail parsed at 09:00 and stopped parsing at 10:00: the alert goes, and its triage starts.
  const alerted = Effect.fnUntraced(function*(key: string) {
    const linked = yield* linkedUser
    yield* ingest(linked.user.id, [responseRecord("TweetDetail", { capturedAt: Date.UTC(2026, 11, 9, 9) })])
    yield* ingest(linked.user.id, [
      responseRecord("TweetDetail", { body: "<html>", capturedAt: Date.UTC(2026, 11, 9, 10) })
    ])
    yield* (yield* RecordedModel).answer({ job: "driftTriage", subject: key, value: { moved: MOVED } })
    yield* (yield* DriftAlerts).xChanged(linked.user.id)
    return linked
  })

  describe("triage", () => {
    it.effect("adds what moved to the drift alert, from the last response that parsed", () =>
      Effect.gen(function*() {
        const { thread, user } = yield* alerted(KEY)

        yield* TriageDrift.execute({ userId: user.id, key: KEY, operation: "TweetDetail" })
        const messages = yield* (yield* ChatTest.ChatTest).messages(thread)
        const [prompt] = yield* (yield* RecordedModel).jobPrompts("driftTriage", KEY)

        assert.deepStrictEqual(
          [messages.at(-1)?.text, JSON.stringify(prompt).includes("<x_response operation=\\\"TweetDetail\\\">")],
          [`**What moved in \`TweetDetail\`**\n\n${MOVED}`, true]
        )
      }))

    it.effect("runs once per alert", () =>
      Effect.gen(function*() {
        yield* TestClock.adjust("1 day")
        const { user } = yield* alerted(NEXT_KEY)

        yield* TriageDrift.execute({ userId: user.id, key: NEXT_KEY, operation: "TweetDetail" })
        yield* TriageDrift.execute({ userId: user.id, key: NEXT_KEY, operation: "TweetDetail" })
        const prompts = yield* (yield* RecordedModel).jobPrompts("driftTriage", NEXT_KEY)

        assert.strictEqual(prompts.length, 1)
      }))
  })
})
