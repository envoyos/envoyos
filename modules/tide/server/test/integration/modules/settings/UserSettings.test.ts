import { assert, describe, layer } from "@effect/vitest"
import { Settings } from "@envoyos/tide-domain/settings/Settings"
import * as Effect from "effect/Effect"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const NOTIFICATIONS = {
  dailyCap: 20,
  briefAt: "07:30",
  alerts: {
    reminder: true,
    replyWindow: true,
    brief: true,
    milestone: true,
    captureNudge: true,
    agent: true,
    xChanged: true,
    missedCycle: true,
    spend: true,
    healthFlag: true,
    match: true,
    learned: true,
    proposals: true
  },
  mutedAccounts: [],
  pausedUntil: null,
  pings: { perDay: 6, on: true }
}

layer(TestFeatures)("UserSettings", (it) => {
  describe("get", () => {
    it.effect("the defaults until the user changes any: UTC, quiet 23:00 to 08:00, every alert on, captures kept forever", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        assert.deepStrictEqual(
          yield* (yield* UserSettings).get(user.id),
          new Settings({ timeZone: "UTC", quietHours: { from: "23:00", to: "08:00" }, notifications: NOTIFICATIONS })
        )
      }))
  })

  describe("update", () => {
    it.effect("changes only what it is given", () =>
      Effect.gen(function*() {
        const settings = yield* UserSettings
        const { user } = yield* ownerFixture
        yield* settings.update(user.id, { timeZone: "Asia/Kolkata" })

        const updated = yield* settings.update(user.id, { quietHours: { from: "22:00", to: "07:00" } })

        assert.deepStrictEqual(
          updated,
          new Settings({
            timeZone: "Asia/Kolkata",
            quietHours: { from: "22:00", to: "07:00" },
            notifications: NOTIFICATIONS
          })
        )
        assert.deepStrictEqual(yield* settings.get(user.id), updated)
      }))

    it.effect("refuses a month cap for the models above the server's", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const refused = yield* Effect.flip(
          (yield* UserSettings).update(user.id, { spend: { dayUsd: 8, monthUsd: 151 } })
        )

        assert.deepStrictEqual([refused._tag, refused.field], ["InvalidRequest", "spend.monthUsd"])
      }))

    it.effect("a capture retention, then forever again with null", () =>
      Effect.gen(function*() {
        const settings = yield* UserSettings
        const { user } = yield* ownerFixture

        const kept = yield* settings.update(user.id, { captureRetentionDays: 90 })
        const forever = yield* settings.update(user.id, { captureRetentionDays: null })

        assert.deepStrictEqual([kept.captureRetentionDays, forever.captureRetentionDays], [90, null])
      }))

    it.effect("quiet hours cleared with null", () =>
      Effect.gen(function*() {
        const settings = yield* UserSettings
        const { user } = yield* ownerFixture
        yield* settings.update(user.id, { quietHours: { from: "23:00", to: "08:00" } })

        const updated = yield* settings.update(user.id, { quietHours: null })

        assert.strictEqual(updated.quietHours, null)
      }))

    it.effect("notifications replaced whole, the clock kept", () =>
      Effect.gen(function*() {
        const settings = yield* UserSettings
        const { user } = yield* ownerFixture

        const updated = yield* settings.update(user.id, {
          notifications: { ...NOTIFICATIONS, dailyCap: 5, alerts: { ...NOTIFICATIONS.alerts, replyWindow: false } }
        })

        assert.deepStrictEqual(updated.notifications, {
          ...NOTIFICATIONS,
          dailyCap: 5,
          alerts: { ...NOTIFICATIONS.alerts, replyWindow: false }
        })
        assert.deepStrictEqual(updated.quietHours, { from: "23:00", to: "08:00" })
      }))

    it.effect("another user's settings are their own", () =>
      Effect.gen(function*() {
        const settings = yield* UserSettings
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        yield* settings.update(owner.user.id, { timeZone: "Asia/Kolkata" })

        assert.strictEqual((yield* settings.get(other.user.id)).timeZone, "UTC")
      }))
  })
})
