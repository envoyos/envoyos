import { NicheScore } from "@envoyos/tide-domain/feeds/Feeds"
import { Sparkline } from "@envoyos/tide-ui/chart"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { NicheMeter } from "@envoyos/tide-ui/tide/feed/niche-meter"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { TargetIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { nicheTrend, trendWords } from "../model/niche.ts"

const ICON = <TargetIcon />

// The shape the skeleton is measured from.
const SAMPLE = new NicheScore({
  pillars: ["A pillar", "Another"],
  posts: 15,
  onTopic: 12,
  share: 0.8,
  level: "strong",
  latest: []
})

function Body({ niche }: { readonly niche: NicheScore }) {
  const latest = useMemo(() => niche.latest.map((post) => post.onTopic), [niche.latest])
  const trend = useMemo(() => nicheTrend(latest), [latest])
  const words = trendWords(trend)
  if (niche.pillars.length === 0) {
    return (
      <CardEmpty
        icon={ICON}
        title="Your niche shows once you have pillars"
        description="Add the topics you post about in Settings."
      />
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <NicheMeter
        share={niche.share}
        level={niche.level}
        onTopic={niche.onTopic}
        posts={niche.posts}
        latest={latest}
      />
      {trend.length < 2 ?
        null :
        (
          <div className="flex items-end justify-between gap-4 border-t border-hairline pt-4 dark:border-border">
            <span className="text-[13px] leading-[18px] text-fg-muted">{words}</span>
            <Sparkline
              values={trend}
              color={trend.at(-1)! >= trend[0]! ? "leaf" : "ember"}
              height={36}
              label={words ?? "Share on your pillars over your last posts"}
              className="w-[120px] shrink-0"
            />
          </div>
        )}
      <ul aria-label="Your pillars" className="flex flex-wrap gap-1.5">
        {niche.pillars.map((pillar) => (
          <li key={pillar} className="rounded-full bg-bg-3 px-2.5 py-1 text-[12px] leading-4 font-medium text-fg-muted">
            {pillar}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * How focused the account is: of its latest originals, the share on its pillars against X's marks, each post on or
 * off topic, and which way it has moved.
 */
export function NicheCard({
  niche,
  onRetry
}: {
  readonly niche: AsyncResult.AsyncResult<NicheScore, unknown>
  readonly onRetry: () => void
}) {
  const render = useCallback((shown: NicheScore) => <Body niche={shown} />, [])
  return (
    <DataCard title="Your focus">
      {AsyncResult.isFailure(niche) ?
        <LoadProblem onRetry={onRetry}>Couldn't load your niche.</LoadProblem> :
        (
          <Skeleton
            data={AsyncResult.isSuccess(niche) ? niche.value : undefined}
            sample={SAMPLE}
            label="Loading your niche"
          >
            {render}
          </Skeleton>
        )}
    </DataCard>
  )
}
