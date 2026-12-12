// Account health: today's flags for every account (Home's banners) and an account's last four weeks (Growth, Health).
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { accountsReactivityKey, liveReactivityKey, TideApiClient } from "../../../lib/api/client.ts"

// A capture can change the day's numbers, so health reads again with the accounts.
const KEYS = [accountsReactivityKey, liveReactivityKey]

/** Today's flags for every account, with their explanation once written. */
export const healthTodayAtom = TideApiClient.query("results", "healthToday", { reactivityKeys: KEYS })

/** The account's health day by day over four weeks, newest first. */
export const healthAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("results", "health", { query: { account, days: 28 }, reactivityKeys: KEYS })
)
