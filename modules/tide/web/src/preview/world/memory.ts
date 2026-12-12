// Heavy's memory: entries of every scope and kind, a few proposals waiting, and each one's history.
import type { Cycle } from "@envoyos/tide-domain/cycles/Cycle"
import type { AccountId, CycleId, DeviceId, MemoryEventId, MemoryId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { MemoryEvent, type MemoryEventData } from "@envoyos/tide-domain/memory/Events"
import {
  type MemoryData,
  MemoryEntry,
  type MemoryField,
  type MemoryKind,
  type MemoryScope
} from "@envoyos/tide-domain/memory/Memory"
import type { Origin } from "@envoyos/tide-domain/Origin"
import * as DateTime from "effect/DateTime"
import { previewId } from "./ids.ts"
import { AGENT_DEVICE } from "./suggestions.ts"

const HOUR = 3_600_000
const DAY = 24 * HOUR
const QUOTE = [{ type: "event" as const, quote: "From the latest account review" }]
const OWNER: Origin = { kind: "owner" }

interface Made {
  readonly scope: MemoryScope
  readonly kind: MemoryKind
  readonly text: string
  readonly field?: MemoryField
  readonly data?: MemoryData
  readonly account?: AccountId
  readonly person?: XUserId
  readonly post?: XPostId
  readonly status?: "active" | "proposed"
  readonly byCycle?: boolean
  readonly seen?: number
  readonly daysAgo: number
  readonly retireWhy?: string
}

/** Heavy's memory as of `now`, about its first account, a person it met and a post of its own. */
export const heavyMemory = (input: {
  readonly now: number
  readonly account: AccountId | undefined
  readonly person: XUserId | undefined
  readonly post: XPostId | undefined
  readonly lastCycle: Cycle | undefined
}): Array<{ entry: MemoryEntry; events: Array<MemoryEvent> }> => {
  const { now, account, person, post, lastCycle } = input
  const cycle: Origin = {
    kind: "cycle",
    deviceId: AGENT_DEVICE as DeviceId,
    ...(lastCycle === undefined ? {} : { cycleId: lastCycle.id as CycleId })
  }
  const made: Array<Made> = [
    { scope: "you", kind: "fact", text: "Builds developer tools in TypeScript, mostly with Effect.", daysAgo: 20 },
    { scope: "you", kind: "preference", text: "Short sentences. No hashtags.", seen: 4, daysAgo: 12 },
    ...(account === undefined ? [] : [
      {
        scope: "account",
        account,
        kind: "brief",
        field: "focus",
        text: "Effect in production, without the hype.",
        daysAgo: 30
      },
      {
        scope: "account",
        account,
        kind: "brief",
        field: "pillars",
        text: "Pillars: Effect, typed errors, shipping",
        data: { _tag: "pillars", values: ["Effect", "typed errors", "shipping"] },
        daysAgo: 30
      },
      {
        scope: "account",
        account,
        kind: "brief",
        field: "goal",
        text: "5,000 followers by 30 June 2027",
        data: { _tag: "goal", followers: 5000, by: DateTime.makeUnsafe("2027-06-30T23:59:59Z") },
        daysAgo: 30
      },
      {
        scope: "account",
        account,
        kind: "brief",
        field: "cadence",
        text: "2 posts, 6 replies a day",
        data: { _tag: "cadence", posts: 2, replies: 6, threads: 1, long: 2 },
        daysAgo: 30
      },
      {
        scope: "account",
        account,
        kind: "brief",
        field: "voice",
        text: "Dry and plain, a little warmer with people you know.",
        status: "proposed",
        byCycle: true,
        daysAgo: 1
      },
      {
        scope: "account",
        account,
        kind: "lesson",
        text: "Question hooks get twice the replies of statements.",
        byCycle: true,
        seen: 3,
        daysAgo: 0
      },
      {
        scope: "account",
        account,
        kind: "preference",
        text: "Skip threads about tooling.",
        byCycle: true,
        status: "proposed",
        daysAgo: 0
      },
      {
        scope: "account",
        account,
        kind: "idea",
        text: "A post on what typed errors caught in last month's outage.",
        byCycle: true,
        daysAgo: 0
      },
      {
        scope: "account",
        account,
        kind: "lesson",
        text: "Posts after 9 PM do worse.",
        seen: 2,
        daysAgo: 9,
        retireWhy: "The last five evening posts did as well as the morning ones."
      }
    ] satisfies Array<Made>),
    ...(person === undefined ? [] : [
      {
        scope: "person",
        person,
        kind: "fact",
        field: "circle",
        text: "In the inner circle.",
        data: { _tag: "circle", name: "inner" },
        daysAgo: 15
      },
      {
        scope: "person",
        person,
        kind: "preference",
        field: "reply",
        text: "Reply carefully.",
        data: { _tag: "reply", rule: "careful" },
        daysAgo: 15
      },
      { scope: "person", person, kind: "fact", text: "Runs the Effect meetup in Berlin.", daysAgo: 6 }
    ] satisfies Array<Made>),
    ...(post === undefined ? [] : [
      { scope: "post", post, kind: "example", text: "More like this: a number in the first line.", daysAgo: 3 }
    ] satisfies Array<Made>)
  ]

  return made.map((each, index) => {
    const id = previewId("memory", index + 1) as MemoryId
    const at = DateTime.makeUnsafe(now - each.daysAgo * DAY - (index + 1) * HOUR)
    const by = each.byCycle === true ? cycle : OWNER
    const status = each.status ?? "active"
    const event = (n: number, data: MemoryEventData) =>
      new MemoryEvent({ id: previewId("mevent", (index + 1) * 10 + n) as MemoryEventId, memoryId: id, at, by, data })
    const entry = new MemoryEntry({
      id,
      scope: each.scope,
      accountId: each.account ?? null,
      xUserId: each.person ?? null,
      postId: each.post ?? null,
      kind: each.kind,
      field: each.field ?? null,
      text: each.text,
      data: each.data ?? null,
      status,
      source: each.byCycle === true ? "agent" : "owner",
      evidence: QUOTE,
      confidence: null,
      seenCount: each.seen ?? 1,
      author: by,
      supersedes: null,
      retireProposal: each.retireWhy === undefined ? null : { why: each.retireWhy, by: cycle, at },
      expiresAt: null,
      createdAt: at,
      updatedAt: at,
      decidedAt: status === "active" ? at : null
    })
    const events = [
      event(1, { kind: "created", status }),
      ...(each.retireWhy === undefined ? [] : [event(2, { kind: "retireProposed", why: each.retireWhy })])
    ]
    return { entry, events }
  })
}
