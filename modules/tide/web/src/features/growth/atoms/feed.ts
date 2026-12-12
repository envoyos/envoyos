// The feed's data, per account: its For You mix over a window, the trends it saw today, who X suggested it follow and
// how focused its own posts are.
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, TideApiClient } from "../../../lib/api/client.ts"
import type { MixWindow } from "../model/mix.ts"

const LIVE = [liveReactivityKey]

/** An account's For You mix over `days` (`account:days`). */
export const mixAtom = Atom.family((key: `${AccountId}:${MixWindow}`) => {
  const [account, days] = key.split(":") as [AccountId, string]
  return TideApiClient.query("feeds", "mix", { query: { account, days: Number(days) }, reactivityKeys: LIVE })
})

/** The trends an account saw over the past day. */
export const trendsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("feeds", "trends", { query: { account, days: 1 }, reactivityKeys: LIVE })
)

/** The people X recommended to an account over 30 days. */
export const recommendationsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("feeds", "recommendations", { query: { account }, reactivityKeys: LIVE })
)

/** How focused the account's latest originals are. */
export const nicheAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("feeds", "niche", { query: { account }, reactivityKeys: LIVE })
)

/** Everything the feed reads of one account over `days`, for the route to read before it shows. */
export const accountFeedAtoms = (account: AccountId, days: MixWindow) => [
  mixAtom(`${account}:${days}`),
  trendsAtom(account),
  recommendationsAtom(account),
  nicheAtom(account)
]
