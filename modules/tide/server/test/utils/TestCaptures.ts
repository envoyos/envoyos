// Captures in tests: uploading a batch and awaiting its parse, and counting what a user's captures wrote.
import type { CaptureId, DeviceId, UserId } from "@envoyos/tide-domain/Ids"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import { count, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Captures } from "../../src/modules/capture/Captures.ts"
import { ParseCapture } from "../../src/modules/capture/ParseCapture.ts"
import { people, peopleSnapshots, relationships } from "../../src/modules/people/tables.ts"
import { Posts } from "../../src/modules/posts/Posts.ts"
import { postMetrics, posts, postStates, sightings } from "../../src/modules/posts/tables.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { upload } from "../fixtures/Captures.ts"

const device = "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId

/**
 * Uploads `records` for `userId` and waits for their parse: starting `ParseCapture` again with the capture's key awaits
 * the one the upload started.
 */
export const ingest = Effect.fnUntraced(function*(userId: UserId, records: Parameters<typeof upload>[0]) {
  const receipt = yield* (yield* Captures).receive(userId, device, upload(records))
  yield* ParseCapture.execute({ userId, captureId: receipt.captureId })
  return receipt.captureId as CaptureId
})

/** Keeps `posts` as `userId`'s captures would: what a reply or quote can answer, an account's own posts. */
export const savePosts = Effect.fnUntraced(function*(userId: UserId, saved: ReadonlyArray<XPost>) {
  const now = yield* DateTime.now
  yield* (yield* Posts).save(yield* Database, userId, saved.map((post) => ({ post, seenAt: now })))
})

/** How many rows of each kind `userId`'s captures wrote. */
export const rowsOf = Effect.fnUntraced(function*(userId: UserId) {
  const db = yield* Database
  const owner = userId as `user_${string}`
  const total = (
    table:
      | typeof posts
      | typeof postMetrics
      | typeof people
      | typeof peopleSnapshots
      | typeof sightings
      | typeof postStates
      | typeof relationships
  ) => db.select({ n: count() }).from(table).where(eq(table.userId, owner)).pipe(Effect.map((rows) => rows[0]!.n))
  return {
    posts: yield* total(posts),
    metrics: yield* total(postMetrics),
    people: yield* total(people),
    snapshots: yield* total(peopleSnapshots),
    sightings: yield* total(sightings),
    states: yield* total(postStates),
    relationships: yield* total(relationships)
  }
})
