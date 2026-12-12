// Results' own data, per account: what works against its median, its goal, the suggestions its posts came from and
// the people around it; and one post's story. Its posts, audience and growth are shared (`atoms/results.ts`).
import type { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { audienceAtom, growthAtom, resultPostsAtom } from "../../../atoms/results.ts"
import { liveReactivityKey, suggestionsReactivityKey, TideApiClient } from "../../../lib/api/client.ts"

const LIVE = [liveReactivityKey]

/** What works for the account over 90 days, against its median. */
export const patternsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("results", "patterns", { query: { account, days: 90 }, reactivityKeys: LIVE })
)

/** The follower goal in the account's brief and how it is going; `null` with none set. */
export const goalAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("accounts", "goal", { params: { id: account }, reactivityKeys: LIVE })
)

/** The account's suggestions that were posted: what each of its posts came from. */
export const postedSuggestionsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("suggestions", "list", {
    query: { account, status: "posted", pageSize: 100 },
    reactivityKeys: [suggestionsReactivityKey, liveReactivityKey]
  })
)

/** The people closest to the account: interactions both ways, recently. */
export const closestAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("people", "list", {
    params: { list: "innerCircle" },
    query: { account, pageSize: 6 },
    reactivityKeys: LIVE
  })
)

/** The account's followers of the past week. */
export const newFollowersAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("people", "list", {
    params: { list: "newFollowers" },
    query: { account, pageSize: 6 },
    reactivityKeys: LIVE
  })
)

/** One of the user's own posts: its analytics and counts over time, and who engaged. */
export const postStoryAtom = Atom.family((id: XPostId) =>
  TideApiClient.query("results", "post", { params: { id }, reactivityKeys: LIVE })
)

/** Everything Results reads of one account, for the route to read before it shows. */
export const accountResultsAtoms = (account: AccountId) => [
  resultPostsAtom(account),
  postedSuggestionsAtom(account),
  patternsAtom(account),
  audienceAtom(account),
  growthAtom(account),
  goalAtom(account),
  closestAtom(account),
  newFollowersAtom(account)
]
