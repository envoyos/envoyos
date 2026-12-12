// An account's experiments: the list, each one's state (arms, posts, medians, intervals), and Abandon.
import type { AccountId, ExperimentId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, suggestionsReactivityKey, TideApiClient } from "../../../lib/api/client.ts"

// Read again after Abandon; a posted suggestion moves an arm's count, so suggestions changing reads them too.
const KEYS = ["experiments", suggestionsReactivityKey, liveReactivityKey]

/** The account's experiments, running first. */
export const experimentsAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("experiments", "list", { query: { account }, reactivityKeys: KEYS })
)

/** One experiment with where it stands: each arm's posts, open suggestions, medians and interval, and whether due. */
export const experimentAtom = Atom.family((id: ExperimentId) =>
  TideApiClient.query("experiments", "get", { params: { id }, reactivityKeys: KEYS })
)

/** Stops a running experiment: it is kept as abandoned, with no verdict. */
export const abandonExperimentAtom = TideApiClient.mutation("experiments", "abandon")
