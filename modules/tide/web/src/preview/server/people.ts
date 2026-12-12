// The mock API's people group: search, profile, history with an account, the smart lists, who waits for an answer
// (and Done), and the user's notes.
import { TideApi } from "@envoyos/tide-domain/Api"
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { circleRank } from "@envoyos/tide-domain/people/Circles"
import {
  ListedPerson,
  PersonDetail,
  PersonRelation,
  type PersonStanding,
  WaitingPerson
} from "@envoyos/tide-domain/people/Person"
import { listsOf } from "@envoyos/tide-domain/people/SmartLists"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { draftedReplyTo } from "../world/growth.ts"
import { markDone } from "../world/growthActions.ts"
import { PEOPLE, personProfile } from "../world/people.ts"
import { interactionsOf, lastInteractionOf, signalsOf } from "../world/relations.ts"
import type { World } from "../world/World.ts"
import { pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const DAY = 86_400_000
const WEEKS = 12

const personIndex = (handle: string) =>
  PEOPLE.findIndex((person) => person.handle.toLowerCase() === handle.toLowerCase())

// Where a person stands with the owner, as the server reads it: the newest active circle and reply rule, from entries
// with no account and, given one, that account's.
const standingOf = (world: World, xUserId: string, account?: AccountId): PersonStanding => {
  const entries = world.memory.map(({ entry }) => entry).filter((entry) =>
    entry.status === "active" && entry.scope === "person" && entry.xUserId === xUserId &&
    (entry.accountId === null || entry.accountId === account)
  ).toSorted((a, b) => b.updatedAt.epochMilliseconds - a.updatedAt.epochMilliseconds)
  const circle = entries.find((entry) => entry.data?._tag === "circle")?.data
  const reply = entries.find((entry) => entry.data?._tag === "reply")?.data
  return {
    circle: circle?._tag === "circle" ? circle.name : null,
    reply: reply?._tag === "reply" ? reply.rule : null
  }
}

const activeAccounts = (world: World) => world.accounts.filter((record) => record.lastCaptureAt !== null)

// Twelve weekly counts ending in today's, with a small wiggle on a slow climb, each person's own.
const followerHistory = (index: number, now: number) => {
  const profile = personProfile(index, now)
  return Array.from({ length: WEEKS }, (_, step) => {
    const weeksAgo = WEEKS - 1 - step
    const wiggle = weeksAgo === 0 ? 0 : Math.sin(index * 2.3 + weeksAgo * 1.7) * 0.004
    return {
      at: DateTime.makeUnsafe(now - weeksAgo * 7 * DAY),
      followers: Math.round(profile.followers * (1 - weeksAgo * 0.0045 + wiggle)),
      following: profile.following - (weeksAgo % 3 === 0 ? weeksAgo : 0),
      posts: profile.posts - weeksAgo * (3 + (index % 3))
    }
  })
}

export const PeopleGroupLive = HttpApiBuilder.group(
  TideApi,
  "people",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const captured = new Map<string, XUser>()
    for (const { card } of preview.world.posts.values()) {
      if (card.author !== null) captured.set(card.author.handle.toLowerCase(), card.author)
    }
    for (const { person } of preview.world.growth.waiting) captured.set(person.handle.toLowerCase(), person)

    const find = (handle: string) => {
      const index = personIndex(handle)
      return index === -1 ? Effect.fail(new NotFound({ resource: "person", id: handle })) : Effect.succeed(index)
    }

    return handlers.handleAll({
      waiting: ({ query }) =>
        Effect.gen(function*() {
          const world = preview.world
          if (query.account !== undefined) yield* requireAccount(world, query.account)
          const items = world.growth.waiting
            .filter((record) => query.account === undefined || record.accountId === query.account)
            .toSorted((a, b) => circleRank(a.standing.circle) - circleRank(b.standing.circle) || a.since - b.since)
            .map((record) =>
              new WaitingPerson({
                accountId: record.accountId,
                person: record.person,
                post: record.post,
                standing: record.standing,
                waitingSince: DateTime.makeUnsafe(record.since),
                suggestionId: draftedReplyTo(world, record.accountId, record.post.post.id),
                stats: record.stats
              })
            )
          return pageOf(items, query)
        }),
      done: ({ params, payload }) =>
        Effect.gen(function*() {
          const world = preview.world
          yield* requireAccount(world, payload.account)
          const waits = world.growth.waiting.some((record) =>
            record.accountId === payload.account && record.person.id === params.xUserId
          )
          if (!waits) return yield* new NotFound({ resource: "person", id: params.xUserId })
          preview.act(markDone(payload.account, params.xUserId))
        }),
      search: ({ query }) =>
        Effect.sync(() => {
          const q = query.q.toLowerCase().replace(/^@/, "")
          const profiles = new Map(captured)
          for (const [index, person] of PEOPLE.entries()) {
            const key = person.handle.toLowerCase()
            if (!profiles.has(key)) profiles.set(key, personProfile(index, preview.world.now))
          }
          const found = [...profiles.values()].filter((person) =>
            [person.handle, person.name, person.bio].some((field) => field?.toLowerCase().includes(q))
          )
          return pageOf(found, query)
        }),
      get: ({ params }) =>
        Effect.gen(function*() {
          const world = preview.world
          const saved = captured.get(params.handle.toLowerCase())
          if (saved !== undefined) {
            return new PersonDetail({
              profile: saved,
              about: null,
              history: [],
              relations: [],
              changes: [],
              standing: standingOf(world, saved.id),
              stats: world.growth.waiting.flatMap((record) => record.person.id === saved.id ? [record.stats] : [])
            })
          }
          const index = yield* find(params.handle)
          const profile = personProfile(index, world.now)
          const accounts = activeAccounts(world)
          return new PersonDetail({
            profile,
            about: {
              basedIn: PEOPLE[index]!.location ?? null,
              source: null,
              handleChanges: index % 4 === 0 ? 1 : 0,
              lastHandleChange: null,
              verifiedSince: profile.verified ? DateTime.makeUnsafe(world.now - 400 * DAY) : null
            },
            history: followerHistory(index, world.now),
            relations: accounts.map((account) => {
              const signals = signalsOf(world, index, account)
              return new PersonRelation({
                accountId: account.account.id,
                follows: signals.follows,
                followedBy: signals.followedBy,
                updatedAt: DateTime.makeUnsafe(account.lastCaptureAt!),
                lists: listsOf(signals, world.now)
              })
            }),
            changes: accounts.flatMap((account) => {
              const signals = signalsOf(world, index, account)
              return signals.followedAt !== null && world.now - signals.followedAt < 7 * DAY
                ? [{
                  accountId: account.account.id,
                  change: "followedBy" as const,
                  at: DateTime.makeUnsafe(signals.followedAt)
                }]
                : []
            }),
            standing: standingOf(world, profile.id),
            stats: world.growth.waiting.flatMap((record) => record.person.id === profile.id ? [record.stats] : [])
          })
        }),
      history: ({ params, query }) =>
        Effect.gen(function*() {
          const handle = captured.get(params.handle.toLowerCase())?.handle ?? PEOPLE[yield* find(params.handle)]!.handle
          const account = yield* requireAccount(preview.world, query.account)
          return pageOf(interactionsOf(preview.world, account, handle), query)
        }),
      list: ({ params, query }) =>
        Effect.gen(function*() {
          const world = preview.world
          const account = yield* requireAccount(world, query.account)
          if (account.lastCaptureAt === null) return pageOf([], query)
          const items = PEOPLE.flatMap((person, index) => {
            const signals = signalsOf(world, index, account)
            if (!listsOf(signals, world.now).includes(params.list)) return []
            return [
              new ListedPerson({
                profile: personProfile(index, world.now),
                follows: signals.follows,
                followedBy: signals.followedBy,
                fromThem: signals.fromThem.recent + signals.fromThem.earlier,
                fromAccount: signals.fromAccount.recent + signals.fromAccount.earlier,
                read: signals.read,
                lastInteractionAt: lastInteractionOf(world, account, person.handle) ??
                  DateTime.makeUnsafe(world.now - (index + 1) * 5 * 3_600_000),
                standing: standingOf(world, personProfile(index, world.now).id, account.account.id)
              })
            ]
          })
          return pageOf(items, query)
        })
    })
  })
)
