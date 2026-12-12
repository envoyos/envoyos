import { AuditEvent } from "@envoyos/tide-domain/audit/AuditEvent"
import { CaptureHealth, type OperationHealth } from "@envoyos/tide-domain/capture/CaptureHealth"
import { Device } from "@envoyos/tide-domain/devices/Device"
import type { AuditEventId, DeviceId, UserId } from "@envoyos/tide-domain/Ids"
import { StorageUsage } from "@envoyos/tide-domain/media/StoredMedia"
import * as DateTime from "effect/DateTime"
import type { Cast } from "./cast.ts"
import { previewId } from "./ids.ts"
import type { World } from "./World.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MB = 1024 * 1024

const at = (now: number, ago: number) => DateTime.makeUnsafe(now - ago)

/** The devices of those who've been around: the extension paired in this browser, and an API client. */
export const devicesOf = (cast: Cast, userId: UserId, now: number): Array<Device> => {
  if (cast.scenario === "newPerson") return []
  const device = (n: number, name: string, scopes: Device["scopes"], made: number, used: number) =>
    new Device({
      id: previewId("device", n) as DeviceId,
      userId,
      name,
      scopes,
      createdAt: at(now, made),
      lastUsedAt: at(now, used),
      revokedAt: null
    })
  return [
    device(2, "Chrome on macOS", ["ingest", "read", "ask"], 60 * DAY, 2 * MINUTE),
    // The agent the made-up suggestions came from (`AGENT_DEVICE`).
    device(1, "Local API client", ["read", "write"], 30 * DAY, 5 * HOUR)
  ]
}

/** The security log, newest first: sign-ins, devices and passkeys over the person's time on tide. */
export const securityLogOf = (cast: Cast, now: number): ReadonlyArray<AuditEvent> => {
  const entries: ReadonlyArray<readonly [AuditEvent["kind"], string, string, number]> = cast.scenario === "newPerson" ?
    [
      ["signedIn", "Signed in on Chrome on macOS", "Chrome on macOS", 6 * DAY],
      ["signedUp", "Joined tide with an invite", "Chrome on macOS", 70 * DAY]
    ] :
    [
      ["signedIn", "Signed in on Chrome on macOS", "Chrome on macOS", 6 * DAY],
      ["sessionEnded", "Ended the session on Edge on Windows", "Chrome on macOS", 8 * DAY],
      ["signedIn", "Signed in on Safari on iPhone", "Safari on iPhone", 12 * DAY],
      ["deviceCreated", "Added the device Local API client", "Chrome on macOS", 30 * DAY],
      ["passkeyAdded", "Added the passkey Google Password Manager on Android", "Chrome on Android", 40 * DAY],
      ["accountVerified", `Verified @${cast.accounts[0]?.handle ?? "mayabuilds"}`, "the extension", 60 * DAY],
      ["deviceCreated", "Paired the device Chrome on macOS (ingest, read, ask)", "Chrome on macOS", 60 * DAY],
      ["signedUp", "Joined tide with an invite", "Chrome on macOS", 70 * DAY]
    ]
  return entries.map(([kind, summary, from, ago], index) =>
    new AuditEvent({ id: previewId("audit", index + 1) as AuditEventId, kind, summary, from, at: at(now, ago) })
  )
}

/** What the person keeps in storage: their draft images and copies of their own posts' images. */
export const storageOf = (world: World): StorageUsage => {
  const drafts = { count: world.media.size, bytes: world.media.size * Math.round(0.42 * MB) }
  const ownImages = [...world.posts.values()]
    .filter((record) => record.own !== null)
    .reduce((sum, record) => sum + record.card.post.media.length, 0)
  const posts = { count: ownImages, bytes: ownImages * Math.round(1.6 * MB) }
  return new StorageUsage({ usedBytes: drafts.bytes + posts.bytes, limitBytes: 1024 * MB, drafts, posts })
}

const failing = (operation: string, responses: number, failures: number, firstFailure: string): OperationHealth => ({
  operation,
  responses,
  failures,
  firstFailure
})

/**
 * How capture is going for each active account: fresh ones busy and mostly clean, a stale one with a failing read;
 * with that read as X changed it, and a request tide doesn't know on the profile pages, when any account is stale.
 */
export const captureHealthOf = (world: World): CaptureHealth => {
  const stale = world.accounts.find((record) =>
    record.account.archivedAt === null && record.lastCaptureAt !== null && record.cast.capture !== "fresh"
  )
  const at = stale?.lastCaptureAt ?? null
  return new CaptureHealth({
    accounts: world.accounts.filter((record) => record.account.archivedAt === null).map((record) => {
      const fresh = record.cast.capture === "fresh"
      return {
        accountId: record.account.id,
        lastCaptureAt: record.lastCaptureAt === null ? null : DateTime.makeUnsafe(record.lastCaptureAt),
        captures: record.lastCaptureAt === null ? 0 : fresh ? 38 + record.cast.n * 5 : 3,
        failing: record.lastCaptureAt === null ?
          [] :
          !fresh ?
          [failing("UserTweets", 12, 12, "data.user.result.timeline: expected an object, got null")] :
          record.cast.n === 2 ?
          [failing(
            "TweetDetail",
            140,
            3,
            "data.threaded_conversation_with_injections_v2.instructions[2]: unknown entry"
          )] :
          []
      }
    }),
    failed: 0,
    unattributed: 0,
    partial: at === null ? 0 : 3,
    drift: at === null ? [] : [{
      operation: "UserTweets",
      broken: true,
      failed: 12,
      total: 12,
      firstFailure: "data.user.result.timeline: expected an object, got null",
      since: DateTime.makeUnsafe(at - 2 * 3_600_000),
      streak: 3,
      lastAt: DateTime.makeUnsafe(at)
    }],
    unknown: at === null ? [] : [{
      operation: "UserPostsTimeline",
      count: 4,
      pageKinds: ["profile"],
      pagePaths: ["/" + stale!.account.handle],
      queryId: "a1b2c3",
      variableKeys: ["count", "userId"],
      firstSeenAt: DateTime.makeUnsafe(at - 2 * 3_600_000),
      lastSeenAt: DateTime.makeUnsafe(at)
    }]
  })
}
