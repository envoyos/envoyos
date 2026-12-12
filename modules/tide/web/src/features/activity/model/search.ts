// The activity screen's state as it lives in the URL: the account, the view, and each view's filters.
import { ActivityKind } from "@envoyos/tide-domain/activity/Activity"
import { AccountId } from "@envoyos/tide-domain/Ids"
import * as Schema from "effect/Schema"

/** The screen's views: everything in order, what was read, links opened, videos watched, searches made. */
export const ActivityView = Schema.Literals(["timeline", "reading", "links", "videos", "searches"])

export type ActivityView = typeof ActivityView.Type

/** The views in the tabs' order, with their labels. */
export const VIEWS: ReadonlyArray<readonly [ActivityView, string]> = [
  ["timeline", "Timeline"],
  ["reading", "Reading"],
  ["links", "Links"],
  ["videos", "Videos"],
  ["searches", "Searches"]
]

/** The kinds the timeline filters by, with their labels. */
export const KINDS: ReadonlyArray<readonly [ActivityKind, string]> = [
  ["action", "Actions"],
  ["read", "Reads"],
  ["click", "Clicks"],
  ["video", "Videos"],
  ["search", "Searches"]
]

/** How long a post must have held the user for the reading list, in seconds. */
export const Dwell = Schema.Literals([2, 10, 30])

export type Dwell = typeof Dwell.Type

export const DWELLS: ReadonlyArray<readonly [Dwell, string]> = [[2, "2s+"], [10, "10s+"], [30, "30s+"]]

/** The screen's search params, each left out when it is the default. */
export const ActivitySearch = Schema.Struct({
  account: Schema.optionalKey(AccountId),
  view: Schema.optionalKey(ActivityView),
  kinds: Schema.optionalKey(Schema.Array(ActivityKind)),
  dwell: Schema.optionalKey(Dwell),
  unengaged: Schema.optionalKey(Schema.Boolean)
})

export type ActivitySearch = typeof ActivitySearch.Type

/**
 * `search` with `change` applied, leaving out what is unset or the default (the timeline, every kind, two seconds, read
 * whether engaged or not). Kinds keep the toolbar's order.
 */
export const withSearch = (
  search: ActivitySearch,
  change: { readonly [K in keyof ActivitySearch]?: ActivitySearch[K] | undefined }
): ActivitySearch => {
  const next = { ...search, ...change }
  const kinds = next.kinds === undefined ?
    [] :
    KINDS.flatMap(([kind]) => next.kinds?.includes(kind) === true ? [kind] : [])
  return {
    ...(next.account === undefined ? {} : { account: next.account }),
    ...(next.view === undefined || next.view === "timeline" ? {} : { view: next.view }),
    ...(kinds.length === 0 || kinds.length === KINDS.length ? {} : { kinds }),
    ...(next.dwell === undefined || next.dwell === 2 ? {} : { dwell: next.dwell }),
    ...(next.unengaged === true ? { unengaged: true } : {})
  }
}

/** The kinds after one is pressed: on when it was off, off when it was on. */
export const toggledKind = (
  kinds: ReadonlyArray<ActivityKind> | undefined,
  kind: ActivityKind
): ReadonlyArray<ActivityKind> =>
  kinds?.includes(kind) === true ? kinds.filter((each) => each !== kind) : [...(kinds ?? []), kind]
