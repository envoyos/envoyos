// The mock API's memory: entries the person writes in the tab, changed by the domain's own rules (who may make what
// active, one active entry per single-valued field), and the context agents read, written by the domain's `contextOf`
// from the world: the brief from each account's profile until memory has one, as the server falls back today.
import { TideApi } from "@envoyos/tide-domain/Api"
import { ContextAnswer, MemoryChange, MemoryDetail } from "@envoyos/tide-domain/api/MemoryApi"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { MemoryId } from "@envoyos/tide-domain/Ids"
import { type BriefLine, contextOf, type ContextWorld } from "@envoyos/tide-domain/memory/Context"
import { MemoryEvent, type MemoryEventData } from "@envoyos/tide-domain/memory/Events"
import { briefOf, isSingleValued, MemoryEntry, type MemoryStatus } from "@envoyos/tide-domain/memory/Memory"
import { retirement, statusOnArrival } from "@envoyos/tide-domain/memory/Promotion"
import type { Origin } from "@envoyos/tide-domain/Origin"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { previewId } from "../world/ids.ts"
import { nextNumber } from "../world/sequence.ts"
import type { World } from "../world/World.ts"
import { pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const OWNER: Origin = { kind: "owner" }

type Remembered = World["memory"][number]

const BRIEF_FIELDS = ["focus", "audience", "voice", "pillars", "avoid"] as const

export const MemoryGroupLive = HttpApiBuilder.group(
  TideApi,
  "memory",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    const find = (id: MemoryId) => {
      const found = preview.world.memory.find((record) => record.entry.id === id)
      return found === undefined ? Effect.fail(new NotFound({ resource: "memory", id })) : Effect.succeed(found)
    }

    const change = (record: Remembered, fields: Partial<MemoryEntry>, data: MemoryEventData) => {
      const at = DateTime.makeUnsafe(Date.now())
      record.entry = new MemoryEntry({ ...record.entry, ...fields, updatedAt: at })
      record.events.push(
        new MemoryEvent({
          id: previewId("mevent", nextNumber(preview.world)) as MemoryEvent["id"],
          memoryId: record.entry.id,
          at,
          by: OWNER,
          data
        })
      )
      return record.entry
    }

    // Before `entry` becomes active: the other active entry of its single-valued field and target, and the one it
    // supersedes, retired as replaced.
    const activate = (entry: MemoryEntry) => {
      for (const other of preview.world.memory) {
        const sameTarget = isSingleValued(entry.field) && other.entry.field === entry.field &&
          other.entry.scope === entry.scope && other.entry.accountId === entry.accountId &&
          other.entry.xUserId === entry.xUserId
        if (other.entry.id === entry.id || other.entry.status !== "active") continue
        if (sameTarget || other.entry.id === entry.supersedes) {
          change(other, { status: "retired" }, { kind: "retired", why: "replaced", supersededBy: entry.id })
        }
      }
    }

    const contextWorld = (account: World["accounts"][number] | undefined): ContextWorld => {
      const day = DateTime.formatIsoDate(
        DateTime.makeZonedUnsafe(preview.world.now, { timeZone: preview.world.settings.timeZone })
      )
      const active = preview.world.memory.map((record) => record.entry).filter((entry) =>
        entry.status === "active" && (entry.accountId === null || entry.accountId === account?.account.id)
      )
      const profile = account?.account
      const brief = profile === undefined ? [] : BRIEF_FIELDS.flatMap((field): Array<BriefLine> => {
        const remembered = active.find((entry) => entry.kind === "brief" && entry.field === field)
        return remembered === undefined ? [] : [{ field, text: remembered.text }]
      })
      const { goal } = briefOf(active)
      const cycle = preview.world.cycles.find((each) => each.status === "finished" && each.summary !== null)
      return {
        day,
        account: profile === undefined ? null : { id: profile.id, handle: profile.handle },
        you: active.filter((entry) => entry.scope === "you" && (entry.kind === "fact" || entry.kind === "preference")),
        brief,
        goal: profile === undefined || goal === null ? null : {
          followers: goal.followers,
          by: DateTime.formatIsoDateUtc(goal.by),
          now: account?.followers ?? null
        },
        cadence: null,
        rules: active.filter((entry) =>
          (entry.kind === "lesson" && entry.scope === "you") ||
          ((entry.kind === "lesson" || entry.kind === "preference") && entry.scope === "account")
        ),
        proposed: preview.world.memory.map((record) => record.entry).filter((entry) =>
          entry.status === "proposed" || (entry.status === "active" && entry.retireProposal !== null)
        ),
        examples: { rewrites: [], posts: [] },
        feedback: null,
        people: [],
        ideas: active.filter((entry) => entry.kind === "idea"),
        lastCycle: cycle?.finishedAt === null || cycle === undefined
          ? null
          : { day: DateTime.formatIsoDateUtc(cycle.finishedAt), summary: cycle.summary! }
      }
    }

    return handlers.handleAll({
      list: ({ query }) =>
        Effect.gen(function*() {
          if (query.account !== undefined) yield* requireAccount(preview.world, query.account)
          const statuses: ReadonlyArray<string> = query.status?.split(",") ?? ["active", "proposed"]
          const items = preview.world.memory.map((record) => record.entry).filter((entry) =>
            statuses.includes(entry.status) &&
            (query.scope === undefined || entry.scope === query.scope) &&
            (query.account === undefined || entry.accountId === query.account) &&
            (query.person === undefined || entry.xUserId === query.person) &&
            (query.post === undefined || entry.postId === query.post) &&
            (query.kind === undefined || entry.kind === query.kind) &&
            (query.field === undefined || entry.field === query.field)
          ).sort((a, b) => b.updatedAt.epochMilliseconds - a.updatedAt.epochMilliseconds)
          return pageOf(items, query)
        }),
      history: ({ query }) =>
        Effect.succeed(pageOf(
          preview.world.memory.filter(({ entry }) => query.account === undefined || entry.accountId === query.account)
            .flatMap(({ entry, events }) =>
              events.map((event) =>
                new MemoryChange({
                  event,
                  text: entry.text,
                  scope: entry.scope,
                  kind: entry.kind,
                  accountId: entry.accountId
                })
              )
            )
            .sort((a, b) => b.event.at.epochMilliseconds - a.event.at.epochMilliseconds),
          query
        )),
      context: ({ query }) =>
        Effect.gen(function*() {
          const account = query.account === undefined ? undefined : yield* requireAccount(preview.world, query.account)
          return new ContextAnswer(contextOf(contextWorld(account)))
        }),
      get: ({ params }) => Effect.map(find(params.id), (record) => new MemoryDetail(record)),
      create: ({ payload }) =>
        Effect.gen(function*() {
          if (payload.account !== undefined) yield* requireAccount(preview.world, payload.account)
          const at = DateTime.makeUnsafe(Date.now())
          const status: MemoryStatus = statusOnArrival("owner", payload.kind, payload.source, 1)
          const entry = new MemoryEntry({
            id: previewId("memory", nextNumber(preview.world)) as MemoryId,
            scope: payload.scope,
            accountId: payload.account ?? null,
            xUserId: payload.person ?? null,
            postId: payload.post ?? null,
            kind: payload.kind,
            field: payload.field ?? null,
            text: payload.text,
            data: payload.data ?? null,
            status,
            source: payload.source,
            evidence: [
              ...(payload.evidence ?? []),
              ...(payload.quote === undefined ? [] : [{ type: "message" as const, quote: payload.quote }])
            ],
            confidence: payload.confidence ?? null,
            seenCount: 1,
            author: OWNER,
            supersedes: payload.supersedes ?? null,
            retireProposal: null,
            expiresAt: payload.expiresAt ?? null,
            createdAt: at,
            updatedAt: at,
            decidedAt: at
          })
          activate(entry)
          const record: Remembered = { entry, events: [] }
          preview.world.memory.unshift(record)
          record.events.push(
            new MemoryEvent({
              id: previewId("mevent", nextNumber(preview.world)) as MemoryEvent["id"],
              memoryId: entry.id,
              at,
              by: OWNER,
              data: { kind: "created", status }
            })
          )
          return entry
        }),
      update: ({ params, payload }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          const { entry } = record
          if (entry.status === "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
          if (payload.data !== undefined && payload.data._tag !== entry.field) {
            return yield* new InvalidRequest({ field: "data", problem: "invalid" })
          }
          const after = { text: payload.text ?? entry.text, data: payload.data ?? entry.data }
          return change(record, {
            ...after,
            ...(payload.expiresAt === undefined ? {} : { expiresAt: payload.expiresAt })
          }, {
            kind: "edited",
            before: { text: entry.text, data: entry.data },
            after
          })
        }),
      accept: ({ params }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          if (record.entry.status === "proposed") {
            activate(record.entry)
            return change(record, { status: "active" }, { kind: "promoted" })
          }
          if (record.entry.status === "active" && record.entry.retireProposal !== null) {
            return change(
              record,
              { status: "retired", retireProposal: null },
              { kind: "retired", why: record.entry.retireProposal.why, supersededBy: null }
            )
          }
          return yield* new Conflict({ reason: "statusNotAllowed" })
        }),
      reject: ({ params, payload }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          const event = { kind: "rejected", why: payload.why ?? null } as const
          if (record.entry.status === "proposed") return change(record, { status: "retired" }, event)
          if (record.entry.retireProposal !== null) return change(record, { retireProposal: null }, event)
          return yield* new Conflict({ reason: "statusNotAllowed" })
        }),
      retire: ({ params, payload }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          if (record.entry.status === "retired" || retirement(record.entry, "owner") !== "retire") {
            return yield* new Conflict({ reason: "statusNotAllowed" })
          }
          return change(
            record,
            { status: "retired", retireProposal: null },
            { kind: "retired", why: payload.why ?? null, supersededBy: null }
          )
        }),
      restore: ({ params }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          if (record.entry.status !== "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
          activate(record.entry)
          return change(record, { status: "active" }, { kind: "restored" })
        })
    })
  })
)
