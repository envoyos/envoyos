import type { CaptureStatus } from "@envoyos/tide-domain/capture/Rebuild"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, CaptureId, UserId, XUserId } from "@envoyos/tide-domain/Ids"
import { pageKindOf } from "@envoyos/tide-x/Pages"
import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import { and, eq, inArray } from "drizzle-orm"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { gunzipSync } from "node:zlib"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Activity } from "../activity/Activity.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { Engagement } from "../engagement/Engagement.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { CopyOwnMedia } from "../media/CopyOwnMedia.ts"
import { storedMedia } from "../media/tables.ts"
import { People } from "../people/People.ts"
import { PeopleStats } from "../people/PeopleStats.ts"
import { Posts } from "../posts/Posts.ts"
import { Publishing } from "../publishing/Publishing.ts"
import { Posting } from "../suggestions/Posting.ts"
import { Trends } from "../trends/Trends.ts"
import { WindowClaims } from "../windows/WindowClaims.ts"
import { accountRows } from "./AccountRows.ts"
import { storedRecordsOf } from "./BatchRecords.ts"
import { diffOf, snapshotOf } from "./CaptureDiff.ts"
import { firstFailureOf, MAX_SAMPLES, type OperationTally, type ReadCapture, readCapture } from "./Readings.ts"
import { captureOperations, captures, parseFailures, unknownOperations } from "./tables.ts"

// What the security log says a verification came from.
const EXTENSION = { address: "", from: "the extension" }

/**
 * The operation `parse_failures` files records under that didn't read as records.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const UNREADABLE_RECORDS = "(unreadable records)"

/**
 * How a parse ended: the capture's status, the items that failed, and the records that didn't read.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ParseOutcome {
  readonly status: CaptureStatus
  readonly failures: number
  readonly quarantined: number
}

/**
 * What a dry run of a capture found: the items failing before and now, and per table the rows added and changed.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CaptureDiff {
  readonly failuresBefore: number
  readonly failuresAfter: number
  readonly tables: Readonly<Record<string, { readonly added: number; readonly changed: number }>>
}

// Fails a dry run's transaction on purpose, so Postgres rolls it back, carrying what it found.
class RolledBack extends Data.TaggedError("RolledBack")<{ readonly diff: CaptureDiff }> {}

/**
 * Reads a stored capture into everything tide keeps of it, for its user, in one transaction: posts and people;
 * sightings, states and relationships; actions, clicks, views, videos, searches and sessions; notifications and who
 * engaged; analytics; trends and recommendations; requests tide doesn't read; and how each operation parsed (items,
 * failures and samples of them, by `PARSER_VERSION`). Each record belongs to the user's account the X account signed
 * in then is (learned from its handle when the account has no X id yet, and verified). An X account the user hasn't
 * added is added, already verified, in the same transaction (`Accounts.adopt`); one they archived, or one past their
 * limit, isn't, and its records write posts and people but nothing about an account, leaving the capture unattributed.
 * Then the accounts' posts are matched to the suggestions they came from and their analytics kept as outcomes
 * (`Publishing`), and the user's own posts' images are copied (`CopyOwnMedia`). A post an account deleted on X is
 * marked deleted, and the open suggestions answering it withdrawn (`Posting.targetsDeleted`). Parsing a capture again
 * changes nothing it wrote.
 *
 * A parse never loses a capture: a record that doesn't read is set aside (`quarantined`), an item that fails is
 * recorded, and a parse that stops (the stored batch unreadable, the parser throwing past a record, a write refused)
 * leaves the capture `failed` with why, to be read again by a rebuild.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CaptureParsing extends Context.Service<CaptureParsing, {
  /** Parses the capture; `undefined` when the user has no such capture. */
  readonly parse: (userId: UserId, captureId: CaptureId) => Effect.Effect<ParseOutcome | undefined>
  /** What parsing the capture again would change, in a transaction rolled back: nothing is written. */
  readonly preview: (userId: UserId, captureId: CaptureId) => Effect.Effect<CaptureDiff | undefined>
}>()("@envoyos/tide-server/CaptureParsing") {
  static readonly layer = Layer.effect(
    CaptureParsing,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const accounts = yield* Accounts
      const posts = yield* Posts
      const people = yield* People
      const activity = yield* Activity
      const engagement = yield* Engagement
      const analytics = yield* Analytics
      const trends = yield* Trends
      const engine = yield* WorkflowEngine.WorkflowEngine
      const publishing = yield* Publishing
      const posting = yield* Posting
      const peopleStats = yield* PeopleStats
      const windows = yield* WindowClaims
      const live = yield* LiveEvents
      const owned = (userId: UserId, captureId: CaptureId) =>
        and(eq(captures.userId, userId as `user_${string}`), eq(captures.id, captureId as `capture_${string}`))

      // The stored batch read back: its row, and its records (those that read, and those set aside), or why it can't be.
      const load = Effect.fnUntraced(function*(userId: UserId, captureId: CaptureId) {
        const [row] = yield* db.select().from(captures).where(owned(userId, captureId)).pipe(Effect.orDie)
        if (row === undefined) return undefined

        const object = yield* storage.get(row.storageKey).pipe(Effect.result)
        if (Result.isFailure(object)) {
          return { row, error: `The stored batch couldn't be read: ${String(object.failure.cause).slice(0, 200)}` }
        }
        const found = object.success
        if (Option.isNone(found)) return { row, error: "The stored batch is gone" }
        const text = Result.try(() => gunzipSync(found.value.body).toString("utf8"))
        const json = Result.flatMap(text, (value) => Result.try(() => JSON.parse(value) as unknown))
        if (Result.isFailure(json)) return { row, error: "The stored batch isn't gzipped JSON" }
        const records = Predicate.hasProperty(json.success, "records") && Array.isArray(json.success.records)
          ? json.success.records as ReadonlyArray<unknown>
          : undefined
        if (records === undefined) return { row, error: "The stored batch has no records" }

        const sentAt = Predicate.hasProperty(json.success, "sentAt") && Predicate.isNumber(json.success.sentAt)
          ? json.success.sentAt
          : undefined
        const stored = storedRecordsOf(records)
        return { row, stored, read: readCapture(stored.records, { receivedAt: row.receivedAt, sentAt }) }
      })

      const markFailed = Effect.fnUntraced(function*(userId: UserId, captureId: CaptureId, error: string) {
        yield* db.update(captures).set({
          status: "failed",
          error: error.slice(0, 1000),
          parsedAt: yield* DateTime.now,
          parserVersion: PARSER_VERSION
        }).where(owned(userId, captureId)).pipe(Effect.orDie)
        yield* Effect.logWarning("A capture failed to parse", { userId, captureId, error: error.slice(0, 300) })
        return { status: "failed", failures: 0, quarantined: 0 } satisfies ParseOutcome
      })

      // The user's account each X account signed in is, learned and verified on the way; none when they haven't added it.
      // `handles` keeps each viewer's handle, for adding the ones they haven't. A dry run only matches accounts.
      const accountsOf = Effect.fnUntraced(function*(userId: UserId, read: ReadCapture, dryRun: boolean) {
        const mine = yield* accounts.list(userId)
        const records = [...read.responses.map(({ record }) => record), ...read.browsing.map(({ record }) => record)]
        const viewers = new Set(records.flatMap((record) => record.viewerId === null ? [] : [record.viewerId]))
        const found = new Map<string, AccountId>()
        const handles = new Map<string, string>()
        for (const viewer of viewers) {
          let account = mine.find((candidate) => candidate.xUserId === viewer)
          const handle = records.find((record) => record.viewerId === viewer && record.viewerHandle !== undefined)
            ?.viewerHandle ?? read.handles.get(viewer)
          if (handle !== undefined) handles.set(viewer, handle)
          if (dryRun) {
            if (account !== undefined) found.set(viewer, account.id)
            continue
          }
          if (account === undefined && handle !== undefined) {
            account = yield* accounts.identify(userId, handle, viewer as XUserId)
          }
          if (account === undefined) continue
          yield* accounts.verify(userId, viewer as XUserId, EXTENSION)
          found.set(viewer, account.id)
        }
        return { found, handles, viewers }
      })

      // Everything the capture writes, in `tx`; returns the rows, how it went, and the accounts its records belong to.
      const write = Effect.fnUntraced(function*(
        tx: Transaction,
        userId: UserId,
        captureId: CaptureId,
        loaded: {
          readonly row: { readonly receivedAt: DateTime.Utc }
          readonly stored: ReturnType<typeof storedRecordsOf>
          readonly read: ReadCapture
        },
        attribution: { readonly found: Map<string, AccountId>; readonly handles: Map<string, string> }
      ) {
        const { read, stored } = loaded
        const { found, handles } = attribution
        const owner = userId as `user_${string}`
        const capture = captureId as `capture_${string}`
        const known = (yield* accounts.list(userId)).map((account) => ({
          id: account.id,
          xUserId: account.xUserId,
          verified: account.verifiedAt !== null
        }))
        // A sighting needs its post: entries whose post the response didn't hold (a reference X sent alone) are left.
        const postIds = new Set<string>(read.posts.map(({ post }) => post.id))

        // X accounts signed in that the user hasn't added are added here, so this capture's rows for them land too.
        for (const [viewer, handle] of handles) {
          if (found.has(viewer)) continue
          const account = yield* accounts.adopt(tx, userId, { xUserId: viewer as XUserId, handle }, EXTENSION)
          if (account === undefined) continue
          found.set(viewer, account.id)
          if (!known.some((candidate) => candidate.id === account.id)) {
            known.push({ id: account.id, xUserId: account.xUserId, verified: true })
          }
        }
        const rows = accountRows(read, captureId, found, known)

        yield* people.save(tx, userId, read.people)
        yield* posts.save(tx, userId, read.posts)
        yield* posts.serve(tx, userId, rows.served.filter((entry) => postIds.has(entry.entry.postId)))
        yield* posts.states(tx, userId, rows.states.filter((state) => postIds.has(state.xPostId)))
        yield* people.relate(tx, userId, rows.relationships)
        yield* people.about(tx, userId, read.abouts)
        yield* people.recommend(tx, userId, rows.recommendations)
        yield* activity.save(tx, userId, rows.activity)
        const deleted = yield* posts.deleted(tx, userId, [
          ...postIds,
          ...rows.activity.actions.flatMap((action) =>
            action.kind === "deletePost" && Predicate.isString(action.xPostId) ? [action.xPostId] : []
          )
        ])
        yield* engagement.save(tx, userId, rows.engagement)
        yield* analytics.save(tx, userId, rows.analytics)
        yield* trends.save(tx, userId, rows.trends)
        if (read.unknown.length > 0) {
          yield* tx.insert(unknownOperations).values(read.unknown.map(({ index, record }) => ({
            userId: owner,
            captureId: capture,
            record: index,
            operation: record.operation,
            method: record.method,
            status: record.status,
            bytes: record.bytes,
            queryId: record.queryId ?? null,
            variableKeys: [...(record.variableKeys ?? [])],
            pagePath: record.pagePath,
            pageKind: pageKindOf(record.pagePath),
            seenAt: DateTime.makeUnsafe(record.capturedAt)
          }))).onConflictDoNothing()
        }

        // How each operation parsed, by this parser: written again whole, so a fixed parser leaves no failure behind.
        const tallies = new Map<string, OperationTally>(
          [...read.tallies].map(([operation, tally]) => [operation, { ...tally, samples: [...tally.samples] }])
        )
        for (const { failure, operation } of rows.failures) {
          const tally = tallies.get(operation)
          if (tally === undefined) continue
          tally.failures += 1
          if (tally.samples.length < MAX_SAMPLES) tally.samples.push(failure)
        }
        yield* tx.delete(captureOperations).where(
          and(eq(captureOperations.userId, owner), eq(captureOperations.captureId, capture))
        )
        yield* tx.delete(parseFailures).where(
          and(eq(parseFailures.userId, owner), eq(parseFailures.captureId, capture))
        )
        if (tallies.size > 0) {
          yield* tx.insert(captureOperations).values([...tallies].map(([operation, tally]) => ({
            userId: owner,
            captureId: capture,
            operation,
            responses: tally.responses,
            items: tally.items,
            failures: tally.failures,
            firstFailure: firstFailureOf(tally),
            parserVersion: PARSER_VERSION
          })))
        }
        const receivedAt = loaded.row.receivedAt
        const failing = [...tallies].filter(([, tally]) => tally.failures > 0).map(([operation, tally]) => ({
          userId: owner,
          captureId: capture,
          operation,
          parserVersion: PARSER_VERSION,
          count: tally.failures,
          samples: tally.samples,
          firstSeenAt: DateTime.makeUnsafe(tally.firstFailedAt ?? receivedAt.epochMilliseconds),
          lastSeenAt: DateTime.makeUnsafe(tally.lastFailedAt ?? receivedAt.epochMilliseconds)
        }))
        if (stored.quarantined.length > 0) {
          const at = receivedAt
          failing.push({
            userId: owner,
            captureId: capture,
            operation: UNREADABLE_RECORDS,
            parserVersion: PARSER_VERSION,
            count: stored.quarantined.length,
            samples: stored.quarantined.slice(0, MAX_SAMPLES).map(({ index, reason }) => ({
              path: `records[${index}]`,
              message: reason
            })),
            firstSeenAt: at,
            lastSeenAt: at
          })
        }
        if (failing.length > 0) yield* tx.insert(parseFailures).values(failing)

        const failures = [...tallies.values()].reduce((sum, tally) => sum + tally.failures, 0)
        return { rows, failures, deleted }
      })

      const parseOnce = Effect.fnUntraced(function*(userId: UserId, captureId: CaptureId) {
        const loaded = yield* load(userId, captureId)
        if (loaded === undefined) return undefined
        if ("error" in loaded) return yield* markFailed(userId, captureId, loaded.error)

        const { found, handles, viewers } = yield* accountsOf(userId, loaded.read, false)
        const { read, stored } = loaded
        const quarantined = stored.quarantined.length
        const times = [
          ...read.responses.map(({ record }) => record.capturedAt),
          ...read.browsing.map(({ record }) => record.capturedAt)
        ]
        const now = yield* DateTime.now

        const { deleted, failures, rows, status } = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const written = yield* write(tx, userId, captureId, loaded, { found, handles })
          const status: CaptureStatus = stored.records.length === 0
            ? "quarantined"
            : written.failures > 0 || quarantined > 0
            ? "partial"
            : "parsed"
          yield* tx.update(captures).set({
            status,
            parsedAt: now,
            parserVersion: PARSER_VERSION,
            error: status === "quarantined" ? stored.quarantined[0]?.reason ?? null : null,
            attributed: [...viewers].every((viewer) => found.has(viewer)),
            accountIds: [...new Set(found.values())],
            quarantined,
            capturedFrom: times.length === 0 ? null : DateTime.makeUnsafe(Math.min(...times)),
            capturedTo: times.length === 0 ? null : DateTime.makeUnsafe(Math.max(...times)),
            flags: read.skew === 0 ? [] : ["clockSkew"]
          }).where(owned(userId, captureId))
          return { ...written, status }
        })).pipe(Effect.orDie)

        // The loop's last steps: the accounts' posts matched to the suggestions they came from, and their results kept.
        yield* publishing.posted(userId, rows.own)
        yield* publishing.analysed(userId, rows.analytics.posts)
        // A post deleted on X leaves nothing to answer: the open suggestions answering it are withdrawn.
        yield* posting.targetsDeleted(userId, deleted)
        // Who waits on the accounts: the people whose posts answered an account, and those the accounts answered.
        // Outside the transaction: a failure is logged and the nightly run repairs it.
        const accountOf = new Map(
          (yield* accounts.list(userId)).flatMap((account) =>
            account.xUserId === null ? [] : [[account.xUserId as string, account.id] as const]
          )
        )
        yield* peopleStats.afterParse(userId, [
          ...rows.engagement.interactions.flatMap(({ accountId, xUserId }) =>
            xUserId === null ? [] : [{ accountId, xUserId }]
          ),
          ...rows.own.flatMap((post) => {
            const accountId = accountOf.get(post.authorId)
            const person = post.replyTo?.userId ?? null
            return accountId === undefined || person === null ? [] : [{ accountId, xUserId: person }]
          })
        ]).pipe(Effect.catchCause((cause) => Effect.logWarning("People stats after a parse failed", { userId }, cause)))
        // Fresh posts by someone in a circle open reply windows, each judged once on `notify`.
        yield* windows.consider(userId, read.posts.map(({ post }) => post))
        yield* live.publish(
          userId,
          LiveEvent.cases.CaptureParsed.make({ captureId, accounts: [...new Set(found.values())] })
        )

        // Copies of the user's own posts' images, for posts with any not copied yet.
        if (rows.ownMedia.length > 0) {
          const copied = yield* db.select({ xPostId: storedMedia.xPostId, n: storedMedia.n }).from(storedMedia).where(
            and(
              eq(storedMedia.userId, userId as `user_${string}`),
              inArray(storedMedia.xPostId, rows.ownMedia.map((post) => post.id))
            )
          ).pipe(Effect.orDie)
          for (const post of rows.ownMedia) {
            if (copied.filter((row) => row.xPostId === post.id).length >= post.media.length) continue
            yield* CopyOwnMedia.execute({ userId, post }, { discard: true }).pipe(
              Effect.provideService(WorkflowEngine.WorkflowEngine, engine)
            )
          }
        }

        return { status, failures, quarantined } satisfies ParseOutcome
      })

      const parse = Effect.fn("CaptureParsing.parse")(function*(userId: UserId, captureId: CaptureId) {
        return yield* parseOnce(userId, captureId).pipe(
          // A parse that stops leaves the capture failed with why; a rebuild reads it again. An interruption isn't one.
          Effect.catchCause((cause) =>
            Cause.hasInterruptsOnly(cause)
              ? Effect.failCause(cause)
              : markFailed(userId, captureId, Cause.pretty(cause))
          )
        )
      })

      const preview = Effect.fn("CaptureParsing.preview")(function*(userId: UserId, captureId: CaptureId) {
        const loaded = yield* load(userId, captureId)
        if (loaded === undefined) return undefined
        const before = yield* db.select({ failures: captureOperations.failures }).from(captureOperations).where(
          and(
            eq(captureOperations.userId, userId as `user_${string}`),
            eq(captureOperations.captureId, captureId as `capture_${string}`)
          )
        ).pipe(Effect.orDie)
        const failuresBefore = before.reduce((sum, row) => sum + row.failures, 0)
        if ("error" in loaded) return { failuresBefore, failuresAfter: failuresBefore, tables: {} }

        const attribution = yield* accountsOf(userId, loaded.read, true)
        const postIds = [...new Set(loaded.read.posts.map(({ post }) => post.id))]
        const personIds = [...new Set(loaded.read.people.map(({ user }) => user.id))]
        return yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const start = yield* snapshotOf(tx, userId, postIds, personIds)
          const { failures } = yield* write(tx, userId, captureId, loaded, attribution)
          const end = yield* snapshotOf(tx, userId, postIds, personIds)
          return yield* new RolledBack({
            diff: { failuresBefore, failuresAfter: failures, tables: diffOf(start, end) }
          })
        })).pipe(
          Effect.catchTag("RolledBack", (rolledBack) => Effect.succeed(rolledBack.diff)),
          Effect.orDie
        )
      })

      return CaptureParsing.of({ parse, preview })
    })
  )
}
