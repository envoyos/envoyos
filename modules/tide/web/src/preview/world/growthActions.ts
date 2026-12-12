// What changes growth: from the panel, a reply window opens, someone starts waiting for an answer, the running
// experiment finishes or a health flag is raised; from the app, the owner is done with someone, sets a post's tags or
// abandons an experiment. Actions, so a reload keeps them.
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import { Experiment } from "@envoyos/tide-domain/experiments/Experiment"
import { HealthDay, type HealthFlag } from "@envoyos/tide-domain/health/Health"
import type { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { PostTags } from "@envoyos/tide-domain/tags/Tags"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import { defineAction } from "../store.ts"
import { openWindowOn, waitingOf } from "./growth.ts"
import { dayOn } from "./health.ts"
import { xId } from "./ids.ts"
import { PEOPLE, personProfile } from "./people.ts"
import { countsOf, makePost } from "./posts.ts"
import { nextNumber } from "./sequence.ts"
import type { World } from "./World.ts"

const MINUTE = 60_000

// A post by `author` written at `at`, kept in the world as seen in the account's feed.
const madePost = (world: World, author: XUser, text: string, at: number): PostCard => {
  const account = world.accounts[0]!.account.id
  const card = makePost({ id: xId(700_000 + nextNumber(world)) as XPostId, author, text, at, counts: countsOf(240) })
  world.posts.set(card.post.id, {
    card,
    seenBy: [account],
    surface: "forYou",
    seenAt: at,
    own: null,
    metrics: [],
    analytics: [],
    onTopic: true
  })
  return card
}

// Someone on X no list holds yet: the first of the world's people not already waiting or in a window.
const someone = (world: World, at: number): XUser => {
  const taken = new Set([
    ...world.growth.waiting.map((each) => each.person.id as string),
    ...world.growth.windows.flatMap((each) => each.post.author === null ? [] : [each.post.author.id as string])
  ])
  const index = PEOPLE.findIndex((_, n) => !taken.has(personProfile(n, at).id))
  return personProfile(index === -1 ? nextNumber(world) % PEOPLE.length : index, at)
}

/** Someone in a circle posts on the first account's feed at `at`: a window opens with its reply, and the app hears. */
export const openWindow = defineAction("openWindow", (world, at) => {
  const account = world.accounts[0]?.account.id
  if (account === undefined) return []
  const now = Number(at)
  const post = madePost(world, someone(world, now), "Shipped the thing, here's what broke.", now)
  const window = openWindowOn(world, account, post, now + MINUTE)
  return [
    LiveEvent.cases.SuggestionCreated.make({
      accountId: account,
      suggestionId: window.suggestionId,
      status: "proposed"
    }),
    LiveEvent.cases.WindowOpened.make({ accountId: account, postId: post.post.id, suggestionId: window.suggestionId })
  ]
})

/** Someone replies to the first account at `at` and waits for an answer, and the app hears. */
export const someoneWaits = defineAction("someoneWaits", (world, at) => {
  const account = world.accounts[0]?.account.id
  if (account === undefined) return []
  const now = Number(at)
  const person = someone(world, now)
  const post = madePost(world, person, "How did you price the first version?", now)
  world.growth.waiting.push(waitingOf(account, person, post, now, world.growth.waiting.length, now))
  return [LiveEvent.cases.WaitingChanged.make({ accountId: account })]
})

/** The owner is done with `xUserId` for `accountId`: they leave the waiting list until they write again. */
export const markDone = defineAction("markDone", (world, accountId, xUserId) => {
  world.growth.waiting = world.growth.waiting.filter((record) =>
    record.accountId !== accountId || record.person.id !== xUserId
  )
  return [LiveEvent.cases.WaitingChanged.make({ accountId: String(accountId) as AccountId })]
})

/** The owner sets an own post's tags (`json`: hook, format, topics, length, taggedAt). */
export const setTags = defineAction("setTags", (world, postId, json) => {
  const tags = JSON.parse(String(json)) as Omit<PostTags, "taggedAt" | "byOwner"> & { readonly taggedAt: number }
  world.growth.tags.set(
    String(postId),
    new PostTags({ ...tags, topics: [...tags.topics], byOwner: true, taggedAt: DateTime.makeUnsafe(tags.taggedAt) })
  )
  return []
})

// An experiment record by id, and its index, for the actions that change it.
const experimentAt = (world: World, id: string) =>
  world.growth.experiments.findIndex((each) => each.experiment.id === id)

/** The owner abandons a running experiment at `at`: it stops, with no verdict. */
export const abandonExperiment = defineAction("abandonExperiment", (world, id, at) => {
  const index = experimentAt(world, String(id))
  const record = world.growth.experiments[index]
  if (record === undefined || record.experiment.status !== "running") return []
  world.growth.experiments[index] = {
    ...record,
    experiment: new Experiment({
      ...record.experiment,
      status: "abandoned",
      finishedAt: DateTime.makeUnsafe(Number(at))
    })
  }
  return []
})

/** The agent finishes the first running experiment at `at`, with a verdict. */
export const finishExperiment = defineAction("finishExperiment", (world, at) => {
  const index = world.growth.experiments.findIndex((each) => each.experiment.status === "running")
  const record = world.growth.experiments[index]
  if (record === undefined) return []
  world.growth.experiments[index] = {
    ...record,
    experiment: new Experiment({
      ...record.experiment,
      status: "done",
      finishedAt: DateTime.makeUnsafe(Number(at)),
      verdict: "Questions reached about 1.3× claims, not clear yet over this many posts."
    })
  }
  return []
})

/** Followers drop on the last account today: a new health flag, with no explanation yet. */
export const raiseHealthFlag = defineAction("raiseHealthFlag", (world, at) => {
  const account = world.accounts.at(-1)?.account.id
  if (account === undefined) return []
  const day = dayOn(Number(at), world.settings.timeZone)
  const days = world.growth.health.get(account) ?? []
  const today = days[0]?.day === day ? days[0] : undefined
  const flag = { code: "unfollowSpike" as const, value: 14, threshold: 10.5 }
  const raised = today === undefined ?
    healthDayOf(account, day, Number(at), flag) :
    new HealthDay({
      ...today,
      flags: [...today.flags.filter((each) => each.code !== flag.code), flag],
      explanation: null
    })
  world.growth.health.set(account, [raised, ...(today === undefined ? days : days.slice(1))])
  return []
})

// A day with only `flag` known: what a new account's first health check holds.
const healthDayOf = (account: AccountId, day: string, at: number, flag: HealthFlag) =>
  new HealthDay({
    accountId: account,
    day,
    reachMedian7d: null,
    reachMedian28d: null,
    engagementRate7d: null,
    followersDelta7d: -flag.value,
    posts7d: 0,
    replies7d: 0,
    unfollows7d: flag.value,
    unfollowsWeeklyAvg28d: 3.5,
    postsLast3d: 0,
    postsToday: 0,
    lastCaptureAt: DateTime.makeUnsafe(at),
    flags: [flag],
    explanation: null
  })
