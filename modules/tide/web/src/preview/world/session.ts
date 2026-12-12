// What the panel does to the daily session: a cycle runs and finishes, a match turns unsure, the cycles stop.
import { Cycle } from "@envoyos/tide-domain/cycles/Cycle"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { CycleId, DeviceId, MemoryEventId, MemoryId } from "@envoyos/tide-domain/Ids"
import { MemoryEvent } from "@envoyos/tide-domain/memory/Events"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import * as DateTime from "effect/DateTime"
import { defineAction } from "../store.ts"
import { exampleFor } from "./editorial.ts"
import { capturedPost, ownPostsOf, proposedOf, replace, unsure } from "./heavy.ts"
import { previewId } from "./ids.ts"
import { createSuggestion } from "./moves.ts"
import { nextNumber } from "./sequence.ts"
import { AGENT_DEVICE } from "./suggestions.ts"

const HOUR = 3_600_000

const CYCLE_DRAFTS = ["post", "thread", "visual"] as const

/** A cycle runs at `at` and finishes: three suggestions, a memory proposal, and the cycle with its summary. */
export const startCycle = defineAction("startCycle", (world, at) => {
  const account = world.accounts[0]?.account.id
  if (account === undefined) return []
  const now = Number(at)
  const id = previewId("cycle", nextNumber(world)) as CycleId
  const by = { kind: "cycle", deviceId: AGENT_DEVICE as DeviceId, cycleId: id } as const
  world.cycles = world.cycles.filter((cycle) => cycle.status !== "running")

  const events = CYCLE_DRAFTS.flatMap((kind, index) =>
    createSuggestion.def.apply(
      world,
      JSON.stringify({ kind, ...exampleFor(world.accounts[0]!.account.handle, kind, "", index), account, by })
    ) ?? []
  )
  const memoryId = previewId("memory", nextNumber(world)) as MemoryId
  const madeAt = DateTime.makeUnsafe(now)
  world.memory.unshift({
    entry: new MemoryEntry({
      id: memoryId,
      scope: "account",
      accountId: account,
      xUserId: null,
      postId: null,
      kind: "lesson",
      field: null,
      text: "Ask about one specific decision when replying to a build log.",
      data: null,
      status: "proposed",
      source: "agent",
      evidence: [{ type: "event", quote: "Which approach did you try first?" }],
      confidence: 0.6,
      seenCount: 1,
      author: by,
      supersedes: null,
      retireProposal: null,
      expiresAt: null,
      createdAt: madeAt,
      updatedAt: madeAt,
      decidedAt: null
    }),
    events: [
      new MemoryEvent({
        id: previewId("mevent", nextNumber(world)) as MemoryEventId,
        memoryId,
        at: madeAt,
        by,
        data: { kind: "created", status: "proposed" }
      })
    ]
  })
  world.cycles.unshift(
    new Cycle({
      id,
      trigger: "manual",
      client: "T3 Code 1.0",
      status: "finished",
      since: DateTime.makeUnsafe(now - 12 * HOUR),
      startedAt: DateTime.makeUnsafe(now - 6 * 60_000),
      finishedAt: madeAt,
      summary: "Drafted a post, a thread and a diagram. There’s one new writing preference to review.",
      counts: {
        accounts: [{
          accountId: account,
          suggestions: { created: 3, updated: 0, withdrawn: 0 },
          memory: { written: 1, promoted: 0, retired: 0 }
        }]
      }
    })
  )
  return [...events, LiveEvent.cases.MemoryChanged.make({ memoryId, status: "proposed" })]
})

/** The newest proposed post turns into an unsure match against one of its account's own posts (made if none). */
export const makeUnsure = defineAction("makeUnsure", (world, at) => {
  const suggestion = proposedOf(world).find((each) => each.kind === "post" && each.match === null)
  if (suggestion === undefined) return []
  const own = ownPostsOf(world, suggestion.accountId)[0] ??
    capturedPost(world, suggestion.accountId, textOf(effectiveDraft(suggestion)), Number(at))
  replace(world, unsure(suggestion, [own]))
  return [
    LiveEvent.cases.SuggestionChanged.make({
      accountId: suggestion.accountId,
      suggestionId: suggestion.id,
      status: "proposed"
    })
  ]
})

/** The cycles stop: none running, and the last one finished 15 hours before `at`. */
export const missCycles = defineAction("missCycles", (world, at) => {
  const ended = Number(at) - 15 * HOUR
  world.cycles = world.cycles
    .filter((cycle) => cycle.status !== "running")
    .map((cycle, index) =>
      index === 0 && cycle.finishedAt !== null ?
        new Cycle({
          ...cycle,
          startedAt: DateTime.makeUnsafe(ended - 9 * 60_000),
          finishedAt: DateTime.makeUnsafe(ended)
        }) :
        cycle
    )
    .filter((cycle) => cycle.finishedAt === null || cycle.finishedAt.epochMilliseconds <= ended)
  const account = world.accounts[0]?.account.id
  const someone = world.suggestions[0]?.suggestion
  // Cycles have no event of their own: a suggestion's change reads them again, as a real cycle's writes do.
  return account === undefined || someone === undefined ? [] : [
    LiveEvent.cases.SuggestionChanged.make({
      accountId: someone.accountId,
      suggestionId: someone.id,
      status: someone.status
    })
  ]
})
