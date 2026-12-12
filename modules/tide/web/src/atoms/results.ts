// How each account's own posts did, as Results and Growth both read it.
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, TideApiClient } from "../lib/api/client.ts"

const LIVE = [liveReactivityKey]

/** The account's posts, newest first, the first 100, with their latest analytics and 24 and 72 hour checkpoints. */
export const resultPostsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("results", "posts", { query: { account, pageSize: 100 }, reactivityKeys: LIVE })
)

/** The account's audience over 28 days: activity by hour of the week, its best times, who they are. */
export const audienceAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("results", "audience", { query: { account }, reactivityKeys: LIVE })
)

/** The account's followers day by day over 90 days, and its posts that brought the most follows. */
export const growthAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("results", "growth", { query: { account, days: 90 }, reactivityKeys: LIVE })
)
