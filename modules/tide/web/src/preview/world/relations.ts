// How each account stands with the world's people: who follows whom, and what passed between them, from the account's
// log (what it did to them) and from their side (replies, mentions, likes and follows captured from X's
// notifications).
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { Interaction } from "@envoyos/tide-domain/people/Person"
import type { PersonSignals } from "@envoyos/tide-domain/people/SmartLists"
import type * as DateTime from "effect/DateTime"
import { interactionsFromAccount, readsByPerson } from "./activityLog.ts"
import { accountXId, PEOPLE } from "./people.ts"
import { rolesOf } from "./roles.ts"
import type { AccountRecord, World } from "./World.ts"

const DAY = 86_400_000

/** A post's text as it shows: without the mention a reply starts with. */
const shown = (card: PostCard) =>
  Array.from(card.post.text).slice(card.post.displayRange[0], card.post.displayRange[1]).join("")

/** Everything between `handle` and `account` both ways, newest first. */
export const interactionsOf = (world: World, account: AccountRecord, handle: string): ReadonlyArray<Interaction> => {
  const log = world.browsing.get(account.account.id)
  const mine = log === undefined ? [] : interactionsFromAccount(log).filter((each) => each.handle === handle).map((
    each
  ) => new Interaction({ direction: "fromAccount", kind: each.kind, at: each.at, post: each.post, text: each.text }))

  const mentions = (world.mentions.get(account.account.id) ?? []).filter((mention) =>
    mention.card.author?.handle === handle
  )
  const seen = new Set(mentions.map((mention) => mention.card.post.id))
  const notified = (world.notifications.get(account.account.id) ?? []).filter((notification) =>
    ["like", "follow", "repost"].includes(notification.kind) &&
    notification.actors.some((actor) => actor.handle === handle)
  )
  // People answering the account in a conversation, which no mention names.
  const answers = [...world.posts.values()].filter(({ card }) =>
    card.author?.handle === handle && card.post.replyTo?.userId === accountXId(account.cast) &&
    !seen.has(card.post.id)
  )

  const theirs = [
    ...mentions.map((mention) =>
      new Interaction({
        direction: "fromThem",
        kind: mention.kind === "replied" ? "reply" : mention.kind === "quoted" ? "quote" : "mention",
        at: mention.at,
        post: mention.card,
        text: shown(mention.card)
      })
    ),
    ...notified.map((notification) =>
      new Interaction({
        direction: "fromThem",
        kind: notification.kind,
        at: notification.at,
        post: notification.posts[0] ?? null,
        text: null
      })
    ),
    ...answers.map(({ card }) =>
      new Interaction({ direction: "fromThem", kind: "reply", at: card.post.createdAt, post: card, text: shown(card) })
    )
  ]
  return [...mine, ...theirs].sort((a, b) => b.at.epochMilliseconds - a.at.epochMilliseconds)
}

/**
 * How the world's `index`th person stands with an account: on its topic they follow each other more and talk more.
 * What passed between them lately is what the account's log and the notifications show; an older, quieter history of
 * likes and replies sits under it, so every smart list has someone.
 */
export const signalsOf = (world: World, index: number, account: AccountRecord): PersonSignals => {
  const person = PEOPLE[index]!
  const onTopic = person.topic === account.cast.topic
  const n = account.cast.n
  const followedBy = onTopic ? (index + n) % 2 === 0 : index % 5 === 0
  const log = world.browsing.get(account.account.id)
  const lately = interactionsOf(world, account, person.handle).filter((each) =>
    world.now - each.at.epochMilliseconds <= 21 * DAY
  )
  const earlier = (index * 3) % 4
  const roles = rolesOf(account.cast)
  const inner = index === roles.inner

  return {
    follows: inner || onTopic && (index + n) % 3 !== 0,
    followedBy: inner || followedBy,
    followers: person.followers,
    followersBefore: Math.round(person.followers * (index % 5 === 2 ? 0.85 : 0.98)),
    fromThem: {
      recent: lately.filter((each) => each.direction === "fromThem").length + (onTopic ? (index * 7 + n) % 3 : 0) +
        (inner || index === roles.unanswered ? 3 : 0),
      earlier
    },
    fromAccount: {
      recent: lately.filter((each) => each.direction === "fromAccount").length + (inner ? 3 : 0),
      earlier: index % 3
    },
    read: (log === undefined ? 0 : readsByPerson(log, 2_000).get(person.handle) ?? 0) + (index * 5) % 4 +
      (index === roles.reader ? 6 : 0),
    followedAt: followedBy && !inner ? world.now - (index % 3 === 0 ? 2 : 90) * DAY : null,
    unfollowedAt: !followedBy && !inner && index % 4 === 1 ? world.now - 5 * DAY : null,
    inNiche: onTopic
  }
}

/** The last time anything passed between the account and a person, or `null` when nothing did. */
export const lastInteractionOf = (world: World, account: AccountRecord, handle: string): DateTime.Utc | null =>
  interactionsOf(world, account, handle)[0]?.at ?? null
