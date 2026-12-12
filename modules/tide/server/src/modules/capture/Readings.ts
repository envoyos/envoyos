// What a capture means, read without IO: its records' responses parsed, how each operation's parsed (items, failures
// and samples of them), and the requests the extension reported tide doesn't read. `AccountRows.ts` turns this into
// the rows every module writes once each record's account is known; `CaptureParsing` reads the stored batch, works
// out the accounts, and writes them in one transaction.
import type {
  BrowsingRecord,
  CaptureRecord,
  ResponseRecord,
  UnknownOperationRecord
} from "@envoyos/tide-domain/capture/Capture"
import type { XAbout } from "@envoyos/tide-domain/x/XUser"
import { actionFailureOf, actionOf } from "@envoyos/tide-x/Actions"
import { aboutOf, restUsersOf } from "@envoyos/tide-x/Context"
import { captureRule } from "@envoyos/tide-x/Operations"
import { type ParsedResponse, type ParseFailure, parseResponse } from "@envoyos/tide-x/Responses"
import type { ParsedUser } from "@envoyos/tide-x/Users"
import * as DateTime from "effect/DateTime"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import type { SeenPerson } from "../people/People.ts"
import type { SeenPost } from "../posts/Posts.ts"

/**
 * At most this many failures of an operation are kept as samples.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MAX_SAMPLES = 5

/** A failure's message is cut to this length: X's issues can quote what they met. */
const MAX_MESSAGE = 300

/**
 * A browser clock this far or more from tide's is off: its records' times are moved by the difference.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CLOCK_SKEW_MS = 5 * 60_000

/**
 * How a capture's responses of one operation parsed.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OperationTally {
  responses: number
  /** Posts, people and actions read, failed or not; a response holding none of them counts as one. */
  items: number
  failures: number
  samples: Array<ParseFailure>
  /** When the first and last failing responses were captured (ms). */
  firstFailedAt: number | null
  lastFailedAt: number | null
}

/**
 * A response read: where it is in the batch, when, and what it held.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReadResponse {
  readonly index: number
  readonly record: ResponseRecord
  readonly at: DateTime.Utc
  readonly body: unknown
  readonly parsed: ParsedResponse | null
}

/**
 * A capture's records read, before its accounts are known.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReadCapture {
  readonly responses: ReadonlyArray<ReadResponse>
  readonly browsing: ReadonlyArray<{ readonly index: number; readonly record: BrowsingRecord }>
  readonly unknown: ReadonlyArray<{ readonly index: number; readonly record: UnknownOperationRecord }>
  readonly posts: ReadonlyArray<SeenPost>
  readonly people: ReadonlyArray<SeenPerson>
  readonly abouts: ReadonlyArray<{ readonly xUserId: string; readonly about: XAbout }>
  readonly tallies: ReadonlyMap<string, OperationTally>
  /** The handles of everyone the capture showed, by X id: how a viewer's own account is identified. */
  readonly handles: ReadonlyMap<string, string>
  /** How far the browser's clock was ahead of tide's when the batch was sent (ms), when that was off; else 0. */
  readonly skew: number
}

const readJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))

/**
 * A tally's first failure as capture health shows it: `path: message`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const firstFailureOf = (tally: OperationTally): string | null => {
  const first = tally.samples[0]
  return first === undefined ? null : first.path === "" ? first.message : `${first.path}: ${first.message}`
}

// A value's shape, by its keys only (never a value's text), two levels deep and cut short: what a sample says of a
// response tide found nothing in.
const shapeOf = (value: unknown, depth = 2): string => {
  if (Array.isArray(value)) return depth === 0 ? "[…]" : `[${value.length === 0 ? "" : shapeOf(value[0], depth - 1)}]`
  if (!Predicate.isObject(value)) return typeof value
  const keys = Object.keys(value).slice(0, 8)
  const inner = keys.map((key) => {
    const child = (value as Record<string, unknown>)[key]
    return depth === 0 || !Predicate.isObject(child) ? key : `${key}{${shapeOf(child, depth - 1)}}`
  })
  return inner.join(", ") + (Object.keys(value).length > keys.length ? ", …" : "")
}

/**
 * Reads a capture's records (each with its place in the stored batch): posts and people from the operations tide
 * parses (and the posts actions made and the people REST lists name), "About this account", the requests tide doesn't
 * read, and how each operation's responses parsed. When the browser's clock was off (it sent the batch at `sentAt` by
 * its clock, tide received it at `receivedAt`, at least {@link CLOCK_SKEW_MS} apart), every record's time is moved by
 * the difference. A record repeated in the batch is read once. A response the parser throws on is a failure of its
 * operation; the others are still read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const readCapture = (
  records: ReadonlyArray<{ readonly index: number; readonly record: CaptureRecord }>,
  clock: { readonly receivedAt: DateTime.Utc; readonly sentAt?: number | undefined }
): ReadCapture => {
  const tallies = new Map<string, OperationTally>()
  const posts: Array<SeenPost> = []
  const people: Array<SeenPerson> = []
  const abouts: Array<{ xUserId: string; about: XAbout }> = []
  const responses: Array<ReadResponse> = []
  const browsing: Array<{ index: number; record: BrowsingRecord }> = []
  const unknown: Array<{ index: number; record: UnknownOperationRecord }> = []
  const ahead = clock.sentAt === undefined ? 0 : clock.sentAt - clock.receivedAt.epochMilliseconds
  const skew = Math.abs(ahead) >= CLOCK_SKEW_MS ? ahead : 0
  const shift = (millis: number) => Math.max(0, millis - skew)
  const correct = <R extends CaptureRecord>(record: R): R => {
    if (skew === 0) return record
    const capturedAt = shift(record.capturedAt)
    if (record.kind === "seen") {
      return { ...record, capturedAt, posts: record.posts.map((post) => ({ ...post, at: shift(post.at) })) }
    }
    if (record.kind === "ui" && record.at !== undefined) return { ...record, capturedAt, at: shift(record.at) }
    return { ...record, capturedAt }
  }
  const addPeople = (users: ReadonlyArray<ParsedUser>, seenAt: DateTime.Utc) => {
    for (const { unknown, user } of users) people.push({ user, seenAt, ...(unknown === undefined ? {} : { unknown }) })
  }

  // The same record twice in a batch (the page read one response through two hooks, a retried flush) counts once.
  const seen = new Set<string>()
  records.forEach(({ index, record: original }) => {
    const key = original.kind === "response"
      ? `response|${original.operation}|${original.capturedAt}|${original.viewerId}|${original.body}`
      : JSON.stringify(original)
    if (seen.has(key)) return
    seen.add(key)
    const record = correct(original)
    if (record.kind === "unknown") {
      unknown.push({ index, record })
      return
    }
    if (record.kind !== "response") {
      browsing.push({ index, record })
      return
    }
    const rule = captureRule(record.operation)
    if (rule !== "parsed" && rule !== "kept") return
    const tally = tallies.get(record.operation) ??
      { responses: 0, items: 0, failures: 0, samples: [], firstFailedAt: null, lastFailedAt: null }
    tallies.set(record.operation, tally)
    tally.responses += 1
    const fail = (failures: ReadonlyArray<ParseFailure>) => {
      if (failures.length === 0) return
      tally.failures += failures.length
      tally.firstFailedAt = Math.min(tally.firstFailedAt ?? record.capturedAt, record.capturedAt)
      tally.lastFailedAt = Math.max(tally.lastFailedAt ?? record.capturedAt, record.capturedAt)
      for (const failure of failures) {
        if (tally.samples.length >= MAX_SAMPLES) break
        tally.samples.push({ path: failure.path, message: failure.message.slice(0, MAX_MESSAGE) })
      }
    }

    // X answered with an error (rate limited, gone): nothing to read, and nothing tide failed at.
    if (record.status >= 400) return
    if (record.bodyChars !== undefined) {
      tally.items += 1
      fail([{
        path: "",
        message: `the extension left out a body of ${record.bodyChars} characters, too large to keep`
      }])
      return
    }
    const body = readJson(record.body)
    if (Result.isFailure(body)) {
      tally.items += 1
      fail([{ path: "", message: "the body isn't JSON (cut short, or not X's API)" }])
      return
    }

    const seenAt = DateTime.makeUnsafe(record.capturedAt)
    const read = Result.try(() => {
      const parsed = rule === "parsed" ? parseResponse(record.operation, body.success) : null
      const action = actionOf({ ...record, body: body.success })
      const actionFailure = actionFailureOf({ ...record, body: body.success })
      const rest = record.operation.startsWith("/1.1/") ? restUsersOf(body.success) : []
      const about = record.operation === "AboutAccountQuery" ? aboutOf(body.success) : undefined
      return { parsed, action, actionFailure, rest, about }
    })
    if (Result.isFailure(read)) {
      tally.items += 1
      fail([{ path: "", message: `the parser threw: ${String(read.failure)}` }])
      return
    }

    const { about, action, actionFailure, parsed, rest } = read.success
    if (parsed !== null) {
      const found = parsed.posts.length + parsed.users.length + parsed.failures.length
      tally.items += Math.max(1, found)
      fail(parsed.failures)
      // A response that isn't an error, holding no post, person or timeline: X answers in a shape tide doesn't know.
      const errorsOnly = Predicate.hasProperty(body.success, "errors") && !Predicate.hasProperty(body.success, "data")
      if (found === 0 && !parsed.timeline && action === undefined && !errorsOnly) {
        fail([{ path: "", message: `nothing tide reads in it (its shape: ${shapeOf(body.success).slice(0, 200)})` }])
      }
      for (const { post, unknownCounts } of parsed.posts) {
        posts.push({ post, seenAt, ...(unknownCounts === undefined ? {} : { unknownCounts }) })
      }
      addPeople(parsed.users, seenAt)
    } else {
      tally.items += 1
    }
    if (actionFailure !== undefined) fail([actionFailure])
    if (action?.created) posts.push({ post: action.created.post, seenAt })
    if (action?.person) addPeople([action.person], seenAt)
    addPeople(rest, seenAt)
    if (about !== undefined) {
      const { userId, ...fields } = about
      abouts.push({ xUserId: userId, about: fields })
    }
    responses.push({ index, record, at: seenAt, body: body.success, parsed })
  })

  return {
    responses,
    browsing,
    unknown,
    posts,
    people,
    abouts,
    tallies,
    handles: new Map(people.map(({ user }) => [user.id, user.handle])),
    skew
  }
}
