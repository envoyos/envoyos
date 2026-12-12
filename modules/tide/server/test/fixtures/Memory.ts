// Memory entries as the owner writes them: an account's brief fields, a person's circle, a fact about a post.
import type { AccountId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { MemoryInput } from "@envoyos/tide-domain/memory/Memory"
import type * as DateTime from "effect/DateTime"

/** An account's brief entry, as the owner writes it: its `pillars`. */
export const pillarsEntry = (account: AccountId, values: ReadonlyArray<string>): MemoryInput => ({
  scope: "account",
  kind: "brief",
  field: "pillars",
  account,
  text: values.join(", "),
  data: { _tag: "pillars", values },
  source: "owner"
})

/** An account's brief entry, as the owner writes it: a follower `goal`. */
export const goalEntry = (account: AccountId, followers: number, by: DateTime.Utc): MemoryInput => ({
  scope: "account",
  kind: "brief",
  field: "goal",
  account,
  text: `Reach ${followers} followers.`,
  data: { _tag: "goal", followers, by },
  source: "owner"
})

/** A person's circle, as the owner writes it: for every account, or for `account` alone. */
export const circleEntry = (person: string, name: string, account?: AccountId): MemoryInput => ({
  scope: "person",
  kind: "fact",
  field: "circle",
  person: person as XUserId,
  ...(account === undefined ? {} : { account }),
  text: `In the ${name} circle.`,
  data: { _tag: "circle", name },
  source: "owner"
})

/** A fact about a post, as the owner writes it. */
export const postFact = (post: XPostId): MemoryInput => ({
  scope: "post",
  kind: "fact",
  post,
  text: "Ask how they started.",
  source: "owner"
})
