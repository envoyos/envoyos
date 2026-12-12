/**
 * tide's posting rules as the calendar draws them: the domain's limits (`scheduleWarnings` in
 * `@tide/domain/plan/Timing`) read live while a post is dragged, and the quiet hours as tinted spans.
 */
import type { QuietHours } from "../../domain/settings/Settings.ts"

import type { CalendarPost, PostingLimits } from "./model.ts"

/** A post the rules read: its day (`YYYY-MM-DD` on the calendar's clock) worked out by the caller. */
export interface RulePost {
  readonly id: string
  readonly accountId: string
  readonly at: number
  readonly day: string
  readonly original: boolean
  readonly state: CalendarPost["state"]
}

/** What placing a post at a time would break: the account's originals too close to it, and its day's originals. */
export interface Spacing {
  /** Ids of the account's other originals within `minutesBetween`. */
  readonly tooClose: ReadonlyArray<string>
  /** The account's originals on that day, the placed one included. */
  readonly originals: number
  /** Whether the day holds more originals than `originalsPerDay`. */
  readonly dayFull: boolean
}

/**
 * The spacing of `placed` among `posts`, by the domain's rules: only originals count, against the account's other
 * originals that are scheduled or posted (a proposed time is nobody's yet).
 */
export const spacingOf = (
  posts: ReadonlyArray<RulePost>,
  placed: Omit<RulePost, "state">,
  limits: PostingLimits
): Spacing => {
  if (!placed.original) return { tooClose: [], originals: 0, dayFull: false }

  const others = posts.filter((post) =>
    post.accountId === placed.accountId && post.id !== placed.id && post.original && post.state !== "proposed"
  )
  const tooClose = others
    .filter((post) => Math.abs(post.at - placed.at) < limits.minutesBetween * 60_000)
    .map((post) => post.id)
  const originals = others.filter((post) => post.day === placed.day).length + 1

  return { tooClose, originals, dayFull: originals > limits.originalsPerDay }
}

/** The days on which some account has more originals than `originalsPerDay`. */
export const fullDays = (posts: ReadonlyArray<RulePost>, limits: PostingLimits): ReadonlySet<string> => {
  const counts = new Map<string, number>()
  for (const post of posts) {
    if (!post.original || post.state === "proposed") continue
    const key = `${post.day} ${post.accountId}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const days = new Set<string>()
  for (const [key, count] of counts) {
    if (count > limits.originalsPerDay) days.add(key.slice(0, key.indexOf(" ")))
  }
  return days
}

const minutesOf = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number)
  return hours * 60 + minutes
}

/** A span of the day in minutes since midnight, `from` included and `to` not. */
export interface Span {
  readonly from: number
  readonly to: number
}

/**
 * The quiet spans between `dayStartHour` and `dayEndHour`: overnight quiet hours are two spans.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const quietSpans = (
  quiet: QuietHours | null | undefined,
  dayStartHour: number,
  dayEndHour: number
): ReadonlyArray<Span> => {
  if (!quiet) return []
  const from = minutesOf(quiet.from)
  const to = minutesOf(quiet.to)
  const spans = from < to ? [{ from, to }] : [{ from: 0, to }, { from, to: 1440 }]
  return spans
    .map((span) => ({ from: Math.max(span.from, dayStartHour * 60), to: Math.min(span.to, dayEndHour * 60) }))
    .filter((span) => span.from < span.to)
}

/**
 * Whether `minutes` since midnight fall in the quiet hours.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const isQuietAt = (quiet: QuietHours | null | undefined, minutes: number): boolean =>
  quietSpans(quiet, 0, 24).some((span) => minutes >= span.from && minutes < span.to)

/** How far into the quiet hours (minutes) a dragged post resists, and how much of the pointer's travel it follows. */
export const QUIET_DETENT = { minutes: 30, give: 0.35 } as const

/**
 * Where a post dragged to `minutes` since midnight is drawn when the quiet hours resist it. For its first
 * `QUIET_DETENT.minutes` into a quiet span, measured from the edge it came in by, it follows only `give` of the
 * pointer's travel; past that it follows 1:1 again, so every quiet time stays reachable. An edge at the grid's own
 * start or end (`from`, `to`) is no way in.
 */
export const resistQuiet = (
  minutes: number,
  spans: ReadonlyArray<Span>,
  grid: Span,
  detent: { readonly minutes: number; readonly give: number } = QUIET_DETENT
): number => {
  const span = spans.find((candidate) => minutes >= candidate.from && minutes < candidate.to)
  if (!span) return minutes

  const edges = [
    ...(span.from > grid.from ? [{ edge: span.from, direction: 1 }] : []),
    ...(span.to < grid.to ? [{ edge: span.to, direction: -1 }] : [])
  ]
  const nearest = edges.sort((a, b) => Math.abs(minutes - a.edge) - Math.abs(minutes - b.edge))[0]
  if (!nearest) return minutes

  const depth = Math.abs(minutes - nearest.edge)
  const resisted = depth <= detent.minutes ?
    depth * detent.give :
    detent.minutes * detent.give + (depth - detent.minutes)
  return nearest.edge + nearest.direction * resisted
}
