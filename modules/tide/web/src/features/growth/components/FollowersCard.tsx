import type { Growth } from "@envoyos/tide-domain/results/Results"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { ChartFrame, TimeChart } from "@envoyos/tide-ui/tide/charts/time-chart"
import { compactCount } from "@envoyos/tide-ui/tide/figure"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ChevronRightIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { growthRanges, openingOf } from "../model/followers.ts"

const HEIGHT = 230
const FRAME = <ChartFrame height={HEIGHT} loading />
const EMPTY = {
  title: "No follower history yet",
  line: "Open your X profile on another day to compare follower counts."
}

const CARD = "flex min-w-0 flex-col gap-5 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2"

function Jump({ marker }: { readonly marker: Growth["markers"][number] }) {
  const params = useMemo(() => ({ postId: marker.card.post.id }), [marker.card.post.id])
  return (
    <li>
      <Link
        to="/growth/posts/$postId"
        params={params}
        className="group flex items-center gap-3 rounded-md px-2 py-2 transition-[background-color,scale] duration-100 hover:bg-hover focus-ring active:scale-[.99]"
      >
        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 flex-1 truncate text-[14px] leading-5 text-fg">
            {openingOf(marker.card.post.text)}
          </span>
          <span className="shrink-0 text-[13px] leading-5 text-fg-muted tabular">
            <span className="font-medium text-fg">+{compactCount(marker.follows)}</span> follows,{" "}
            {compactCount(marker.impressions)} seen
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
      </Link>
    </li>
  )
}

/** The posts that brought the most follows, each opening its story. */
function Jumps({ markers }: { readonly markers: Growth["markers"] }) {
  const top = useMemo(() => markers.toSorted((a, b) => b.follows - a.follows).slice(0, 3), [markers])
  if (top.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-t border-hairline pt-3 dark:border-border">
      <h3 className="px-2 text-[13px] leading-[18px] text-fg-muted">Posts behind the jumps</h3>
      <ol className="-mx-2 flex flex-col">
        {top.map((marker) => <Jump key={marker.card.post.id} marker={marker} />)}
      </ol>
    </div>
  )
}

/**
 * The account's followers over 90 days, Aave's chart card: the count now (or at the point read), the change over the
 * range, 7, 30 and 90 day ranges, the posts that brought the most follows ringed on their day and listed under it.
 */
export function FollowersCard({
  growth,
  timeZone,
  onRetry
}: {
  readonly growth: AsyncResult.AsyncResult<Growth, unknown>
  readonly timeZone: string
  readonly onRetry: () => void
}) {
  const data = AsyncResult.isSuccess(growth) ? growth.value : undefined
  const render = useCallback(
    (shown: Growth) => (
      <>
        <TimeChart
          title="Followers"
          ranges={growthRanges(shown, timeZone)}
          defaultRange="30D"
          height={HEIGHT}
          empty={EMPTY}
        />
        <Jumps markers={shown.markers} />
      </>
    ),
    [timeZone]
  )

  return (
    <section aria-label="Follower growth" className={CARD}>
      {AsyncResult.isFailure(growth) ?
        <LoadProblem onRetry={onRetry}>Couldn't load your follower growth.</LoadProblem> :
        <Skeleton data={data} skeleton={FRAME} label="Loading your follower growth">{render}</Skeleton>}
    </section>
  )
}
