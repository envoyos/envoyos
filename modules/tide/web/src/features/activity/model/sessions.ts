// The timeline grouped the way people remember browsing: by day, then by session.
import { TZDate } from "@date-fns/tz"
import type { ActivityItem, BrowsingSession } from "@envoyos/tide-domain/activity/Activity"
import { differenceInCalendarDays, format } from "date-fns"

/** A session and what was done in it; `session` is `null` for things done outside any session tide saw. */
export interface SessionGroup {
  readonly key: string
  readonly session: BrowsingSession | null
  readonly items: ReadonlyArray<ActivityItem>
}

/** A line of the timeline: a day's heading, or a session under it. */
export type TimelineLine =
  | { readonly _tag: "Day"; readonly key: string; readonly label: string }
  | { readonly _tag: "Session"; readonly key: string; readonly group: SessionGroup }

// The extension closes a session after a pause; an action a moment either side still belongs to it.
const SLACK_MS = 60_000

const sessionOf = (at: number, sessions: ReadonlyArray<BrowsingSession>): BrowsingSession | null =>
  sessions.find((session) =>
    at >= session.startedAt.epochMilliseconds - SLACK_MS && at <= session.endedAt.epochMilliseconds + SLACK_MS
  ) ?? null

/**
 * The items (newest first) in their sessions, newest first: each run of items in one session is one group, and a
 * run outside every session is a group of its own.
 */
export const groupBySession = (
  items: ReadonlyArray<ActivityItem>,
  sessions: ReadonlyArray<BrowsingSession>
): ReadonlyArray<SessionGroup> => {
  const groups: Array<{ key: string; session: BrowsingSession | null; items: Array<ActivityItem> }> = []
  for (const item of items) {
    const at = item.at.epochMilliseconds
    const session = sessionOf(at, sessions)
    const last = groups.at(-1)
    if (last !== undefined && last.session === session) {
      last.items.push(item)
      continue
    }
    const key = session === null ? `loose-${at}` : `session-${session.startedAt.epochMilliseconds}`
    groups.push({ key, session, items: [item] })
  }
  return groups
}

/** A day as the timeline heads it: "Today", "Yesterday", then "Monday 7 December". */
export const dayLabel = (at: number, now: number, timeZone: string): string => {
  const day = new TZDate(at, timeZone)
  const days = differenceInCalendarDays(new TZDate(now, timeZone), day)
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : format(day, "EEEE d MMMM")
}

/** The groups as lines, each day's heading before its first group. */
export const timelineLines = (
  groups: ReadonlyArray<SessionGroup>,
  now: number,
  timeZone: string
): ReadonlyArray<TimelineLine> => {
  const lines: Array<TimelineLine> = []
  let day: string | null = null
  for (const group of groups) {
    const at = group.session?.endedAt.epochMilliseconds ?? group.items[0]!.at.epochMilliseconds
    const label = dayLabel(at, now, timeZone)
    if (label !== day) {
      lines.push({ _tag: "Day", key: `day-${label}`, label })
      day = label
    }
    lines.push({ _tag: "Session", key: group.key, group })
  }
  return lines
}

/** Fold consecutive clicks on the same target while keeping each event available. */
export function clickRuns(items: ReadonlyArray<ActivityItem>) {
  const runs: Array<{ first: ActivityItem; repeats: Array<ActivityItem> }> = []
  for (const item of items) {
    const run = runs.at(-1)
    const first = run?.first
    if (
      run && first?.kind === "click" && item.kind === "click" && item.click === first.click &&
      item.href === first.href && item.label === first.label && item.post?.post.id === first.post?.post.id &&
      first.at.epochMilliseconds - item.at.epochMilliseconds <= 60_000
    ) {
      run.repeats.push(item)
    } else runs.push({ first: item, repeats: [] })
  }
  return runs
}
