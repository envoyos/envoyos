// What works by tag, in words: each dimension's rows against the account's median, values said as people say them,
// and the sources suggestions came from.
import type { ByTag, TagDimension, TagStat } from "@envoyos/tide-domain/results/ByTag"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import type { Source } from "@envoyos/tide-domain/suggestions/SourceStats"
import type { LiftRow } from "@envoyos/tide-ui/tide/charts/lift-bars"

/** The dimensions, in the card's order, with their headings. */
export const DIMENSIONS: ReadonlyArray<readonly [TagDimension, string]> = [
  ["format", "Format"],
  ["hook", "How it opens"],
  ["topic", "Topic"],
  ["length", "Length"],
  ["repurposed", "Repurposed"]
]

// Keyed in lower case: by tag compares values in lower case, so "howTo" arrives as "howto".
const VALUES: Readonly<Record<string, string>> = {
  oneliner: "One-liner",
  take: "Take",
  story: "Story",
  list: "List",
  howto: "How-to",
  question: "Question",
  announcement: "Announcement",
  thread: "Thread",
  meme: "Meme",
  media: "Media",
  short: "Short, under 100",
  medium: "Medium, to 280",
  long: "Long, over 280",
  original: "Not repurposed",
  repurposed: "Repurposed"
}

/** A tag's value in words: "How-to", "Short, under 100"; a hook or a topic as written, its first letter raised. */
export const tagWords = (dimension: TagDimension, value: string): string =>
  dimension === "hook" || dimension === "topic" ?
    value.charAt(0).toUpperCase() + value.slice(1) :
    VALUES[value.toLowerCase()] ?? value

// Past this many groups with too few posts, a dimension says how many more there are instead of listing them.
const TOO_FEW_SHOWN = 4

const detailOf = (stat: TagStat): string => `${stat.posts} ${stat.posts === 1 ? "post" : "posts"}`

/**
 * A dimension's groups as lift rows, best first, then a few with too few posts (greyed), and how many more of those
 * are left out.
 */
export const tagRowsOf = (
  byTag: ByTag,
  dimension: TagDimension,
  engagement = false
): { readonly rows: ReadonlyArray<LiftRow>; readonly hidden: number } => {
  const stats = byTag.stats.filter((stat) => stat.dimension === dimension)
  const metric = engagement ? "medianRelativeEngagement" : "medianRelativeImpressions"
  const counted = stats.filter((stat) => !stat.tooFew && stat[metric] !== null).sort((a, b) =>
    (b[metric] ?? 0) - (a[metric] ?? 0)
  )
  const few = stats.filter((stat) => stat.tooFew)
  const row = (stat: TagStat): LiftRow => ({
    key: stat.value,
    label: tagWords(dimension, stat.value),
    lift: stat.tooFew ? null : stat[metric],
    detail: detailOf(stat)
  })
  return {
    rows: [...counted.map(row), ...few.slice(0, TOO_FEW_SHOWN).map(row)],
    hidden: Math.max(0, few.length - TOO_FEW_SHOWN)
  }
}

/** Where suggestions came from, as the sources table names them. */
export const SOURCES: Readonly<Record<Source, string>> = {
  cycle: "Your agent",
  ask: "Ask",
  window: "Reply windows",
  owner: "You",
  model: "tide"
}

/** Each kind of suggestion, as the sources table names it. */
export const KINDS: Readonly<Record<SuggestionKind, string>> = {
  reply: "Reply",
  mentionReply: "Reply to a mention",
  post: "Post",
  thread: "Thread",
  quote: "Quote",
  videoIdea: "Video idea",
  visual: "Visual",
  article: "Article"
}
