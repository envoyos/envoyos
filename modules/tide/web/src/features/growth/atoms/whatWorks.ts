// What works for an account: its posts by tag and its suggestions by source, over 28 or 90 days.
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, suggestionsReactivityKey, TideApiClient } from "../../../lib/api/client.ts"

/** The days What works reads: four weeks, or about three months. */
export type StatsDays = "28" | "90"

/** The account's posts by tag over `days`, each group against its median. */
export const byTagAtom = Atom.family((account: AccountId) =>
  Atom.family((days: StatsDays) =>
    TideApiClient.query("results", "byTag", { query: { account, days }, reactivityKeys: [liveReactivityKey] })
  )
)

/** The account's suggestions over `days`, by where they came from and their kind: made, posted, skipped, expired. */
export const sourcesAtom = Atom.family((account: AccountId) =>
  Atom.family((days: StatsDays) =>
    TideApiClient.query("results", "sources", {
      query: { account, days },
      reactivityKeys: [suggestionsReactivityKey, liveReactivityKey]
    })
  )
)

/** Sets one of the account's own posts' tags as the owner's: the nightly tagger never changes them after. */
export const setPostTagsAtom = TideApiClient.mutation("results", "tags")
