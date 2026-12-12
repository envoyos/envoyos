// An account's For You as X served it: how much came from people it follows, how much X picked, how much was paid
// for, as the share bar's parts and one sentence.
import type { FeedMix } from "@envoyos/tide-domain/feeds/Feeds"
import type { SharePart } from "@envoyos/tide-ui/tide/charts/share-bar"

/** The mix as the share bar's parts, each source in its fixed series colour. */
export const mixParts = (mix: FeedMix): ReadonlyArray<SharePart> => [
  { key: "followed", label: "People you follow", value: mix.followed, slot: 1 },
  { key: "recommended", label: "Picked by X", value: mix.recommended, slot: 2 },
  { key: "promoted", label: "Ads", value: mix.promoted, slot: 3 }
]

/** The mix in a sentence: who decides most of what the account sees. `null` with nothing captured. */
export const mixLine = (mix: FeedMix): string | null => {
  if (mix.posts === 0) return null
  const picked = Math.round((mix.recommended / mix.posts) * 100)
  const followed = Math.round((mix.followed / mix.posts) * 100)
  return picked > followed
    ? `X picks ${picked}% of what you see; ${followed}% comes from people you follow`
    : `${followed}% of what you see comes from people you follow; X picks ${picked}%`
}

/** The windows the mix can be read over, as toggles. */
export const MIX_WINDOWS = [
  { id: "1D", days: 1, description: "Today" },
  { id: "7D", days: 7, description: "Past 7 days" },
  { id: "30D", days: 30, description: "Past 30 days" }
] as const

export type MixWindow = (typeof MIX_WINDOWS)[number]["days"]
