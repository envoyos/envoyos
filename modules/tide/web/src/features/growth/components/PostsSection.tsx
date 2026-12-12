import type { Patterns } from "@envoyos/tide-domain/results/Results"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Figure } from "@envoyos/tide-ui/tide/figure"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { type Stat, StatStrip } from "@envoyos/tide-ui/tide/overview/stat-strip"
import { EyeIcon } from "lucide-react"
import { useCallback, useId, useMemo } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import type { PostRow } from "../model/table.ts"
import { PostsTable } from "./PostsTable.tsx"

const ICON = <EyeIcon />
const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })
const NO_ROWS: ReadonlyArray<PostRow> = []

interface Summary {
  readonly posts: number
  readonly median: number
  readonly rate: number
  readonly best: number
}

const SAMPLE: Summary = { posts: 30, median: 2_400, rate: 0.031, best: 12_000 }

const statsOf = (summary: Summary): ReadonlyArray<Stat> => [
  { label: "Posts", value: <Figure value={summary.posts} compact={false} />, detail: "Last 90 days" },
  { label: "Median reach", value: <Figure value={summary.median} />, detail: "Impressions per post" },
  { label: "Engagement", value: PERCENT.format(summary.rate), detail: "Median rate" },
  { label: "Best post", value: <Figure value={summary.best} />, detail: "Impressions" }
]

/**
 * The account's posts: four numbers on them (count, median impressions, median engagement rate, the best post), then
 * the table. Before any analytics, an illustrated line on how to get them.
 */
export function PostsSection({
  rows,
  limited,
  patterns,
  failed,
  timeZone,
  onRetry
}: {
  readonly limited: boolean
  readonly rows: ReadonlyArray<PostRow> | undefined
  readonly patterns: Patterns | undefined
  readonly failed: boolean
  readonly timeZone: string
  readonly onRetry: () => void
}) {
  const id = useId()
  const summary = useMemo((): Summary | undefined =>
    rows === undefined || patterns === undefined ? undefined : {
      posts: patterns.overall.posts,
      median: patterns.overall.medianImpressions,
      rate: patterns.overall.medianEngagementRate,
      best: Math.max(0, ...rows.map((row) => row.impressions ?? 0))
    }, [patterns, rows])
  const renderStats = useCallback((shown: Summary) => <StatStrip stats={statsOf(shown)} />, [])

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <h2 id={id} className="px-0.5 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-fg">Your posts</h2>
      {failed ?
        <LoadProblem onRetry={onRetry}>Couldn't load your posts.</LoadProblem> :
        rows !== undefined && rows.length === 0 ?
        (
          <div className="rounded-[14px] bg-bg shadow-card dark:bg-bg-2">
            <CardEmpty
              icon={ICON}
              title="No post analytics yet"
              description="Open your posts' analytics on X with the extension on."
            />
          </div>
        ) :
        (
          <>
            <div className="rounded-[14px] bg-bg px-5 py-4 shadow-card dark:bg-bg-2">
              <Skeleton data={summary} sample={SAMPLE} label="Loading your numbers">{renderStats}</Skeleton>
            </div>
            {limited && (
              <p className="text-[13px] text-fg-muted">
                The table and best post cover your {rows?.length} most recent posts.
              </p>
            )}
            <PostsTable rows={rows ?? NO_ROWS} timeZone={timeZone} loading={rows === undefined} />
          </>
        )}
    </section>
  )
}
