import { assert, describe, layer } from "@effect/vitest"
import { DEFAULT_NOTIFICATIONS } from "@envoyos/tide-domain/settings/Settings"
import * as ChatTest from "effect/chat/ChatTest"
import * as Effect from "effect/Effect"
import { DriftAlerts } from "../../../../src/modules/alerts/DriftAlerts.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const broken = (capturedAt: number) => responseRecord("TweetDetail", { body: "<html>", capturedAt })
const report = (record: number) =>
  ({
    kind: "unknown",
    operation: "HomeFollowingTimeline",
    method: "GET",
    status: 200,
    bytes: null,
    pagePath: "/home",
    capturedAt: Date.UTC(2026, 11, 9, 10) + record,
    viewerId: VIEWER.id
  }) as never

layer(TestFeatures)("DriftAlerts", (it) => {
  describe("xChanged", () => {
    it.effect("an operation whose every item failed: one message with it, its failures, the first error and what to do", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* ingest(user.id, [broken(Date.UTC(2026, 11, 9, 10))])

        const sent = yield* (yield* DriftAlerts).xChanged(user.id)
        const messages = yield* chat.messages(thread)

        assert.strictEqual(sent, 1)
        assert.strictEqual(
          messages[0]?.text,
          [
            "**X changed what it sends**",
            "tide couldn't read 1 of 1 items in `TweetDetail`.",
            "First error: `the body isn't JSON (cut short, or not X's API)`",
            "Nothing is lost: the captures are kept. Fix the parser in `packages/x`, raise `PARSER_VERSION`, then " +
            "rebuild with `reparse --below <the new version>` (try `--dry-run` first)."
          ].join("\n\n")
        )
      }))

    it.effect("checked again the same day: nothing more sent", () =>
      Effect.gen(function*() {
        const drift = yield* DriftAlerts
        const { user } = yield* linkedUser
        yield* ingest(user.id, [broken(Date.UTC(2026, 11, 9, 10))])

        const sent = [yield* drift.xChanged(user.id), yield* drift.xChanged(user.id)]

        assert.deepStrictEqual(sent, [1, 0])
      }))

    it.effect("read clean again after the alert: a message saying so, once", () =>
      Effect.gen(function*() {
        const drift = yield* DriftAlerts
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* ingest(user.id, [broken(Date.UTC(2026, 11, 9, 10))])
        yield* drift.xChanged(user.id)
        yield* ingest(user.id, [responseRecord("TweetDetail", { capturedAt: Date.UTC(2026, 11, 9, 11) })])

        const sent = [yield* drift.xChanged(user.id), yield* drift.xChanged(user.id)]
        const messages = yield* chat.messages(thread)

        assert.deepStrictEqual(sent, [1, 0])
        assert.isTrue(messages[1]?.text.startsWith("**Reading X again**\n\n`TweetDetail` parsed clean"))
      }))

    it.effect("the alert turned off in Settings: nothing sent", () =>
      Effect.gen(function*() {
        const { user } = yield* linkedUser
        yield* (yield* UserSettings).update(user.id, {
          notifications: { ...DEFAULT_NOTIFICATIONS, alerts: { ...DEFAULT_NOTIFICATIONS.alerts, xChanged: false } }
        })
        yield* ingest(user.id, [broken(Date.UTC(2026, 11, 9, 10))])

        assert.strictEqual(yield* (yield* DriftAlerts).xChanged(user.id), 0)
      }))

    it.effect("a request tide doesn't know, seen twice on a page it reads: one message naming it and the page", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* ingest(user.id, [report(0), report(1)])

        const sent = yield* (yield* DriftAlerts).xChanged(user.id)
        const messages = yield* chat.messages(thread)

        assert.strictEqual(sent, 1)
        assert.include(messages[0]?.text ?? "", "- `HomeFollowingTimeline` on home")
      }))

    it.effect("a request tide doesn't know, seen once: nothing sent yet", () =>
      Effect.gen(function*() {
        const { user } = yield* linkedUser
        yield* ingest(user.id, [report(0)])

        assert.strictEqual(yield* (yield* DriftAlerts).xChanged(user.id), 0)
      }))
  })
})
