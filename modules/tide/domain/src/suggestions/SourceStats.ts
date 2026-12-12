/**
 * Which source of suggestions earns its keep: per kind and author (the cycle, Ask, a reply window, the owner, another
 * model job), how many were made and what became of them, and how the posted ones did.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import type { Origin } from "../Origin.ts"
import { median } from "../results/Median.ts"
import { SuggestionKind } from "./Kinds.ts"
import type { SuggestionStatus } from "./Lifecycle.ts"

/**
 * Where a suggestion came from.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Source = Schema.Literals(["cycle", "ask", "window", "owner", "model"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Source = typeof Source.Type

/**
 * A suggestion's source from its origin: a reply window's draft is `window`; tide itself counts with the models.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const sourceOf = (origin: Origin): Source => {
  switch (origin.kind) {
    case "cycle":
    case "ask":
    case "owner":
      return origin.kind
    case "model":
      return origin.job === "windowDraft" ? "window" : "model"
    case "server":
      return "model"
  }
}

/**
 * One source's suggestions of one kind: made, posted, skipped, expired and withdrawn, and the median relative
 * impressions of those posted with an outcome (`null` with none).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SourceStat = Schema.Struct({
  kind: SuggestionKind,
  source: Source,
  created: Schema.Int,
  posted: Schema.Int,
  skipped: Schema.Int,
  expired: Schema.Int,
  withdrawn: Schema.Int,
  medianRelativeImpressions: Schema.NullOr(Schema.Number)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SourceStat = typeof SourceStat.Type

/**
 * Suggestions grouped by kind and source, the most made first.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sourceStatsOf = (
  rows: ReadonlyArray<{
    readonly kind: SuggestionKind
    readonly origin: Origin
    readonly status: SuggestionStatus
    readonly relative: number | null
  }>
): ReadonlyArray<SourceStat> => {
  const groups = new Map<string, Array<(typeof rows)[number]>>()
  for (const row of rows) {
    const key = `${row.kind}:${sourceOf(row.origin)}`
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups.values()].map((members) => {
    const count = (status: SuggestionStatus) => members.filter((member) => member.status === status).length
    return {
      kind: members[0]!.kind,
      source: sourceOf(members[0]!.origin),
      created: members.length,
      posted: count("posted"),
      skipped: count("skipped"),
      expired: count("expired"),
      withdrawn: count("withdrawn"),
      medianRelativeImpressions: median(
        members.flatMap((member) => member.status === "posted" && member.relative !== null ? [member.relative] : [])
      )
    }
  }).sort((a, b) => b.created - a.created || a.kind.localeCompare(b.kind) || a.source.localeCompare(b.source))
}
