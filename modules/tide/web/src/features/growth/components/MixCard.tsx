import { FeedMix } from "@envoyos/tide-domain/feeds/Feeds"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { ShareBar } from "@envoyos/tide-ui/tide/charts/share-bar"
import { Figure } from "@envoyos/tide-ui/tide/figure"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { AppWindowIcon } from "lucide-react"
import { useCallback } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { appName } from "../../../lib/identity.ts"
import { mixLine, mixParts } from "../model/mix.ts"

const ICON = <AppWindowIcon />

// The shape the skeleton is measured from.
const SAMPLE = new FeedMix({ posts: 1_000, followed: 400, recommended: 540, promoted: 60, topics: [], pushed: [] })

function Body({ mix }: { readonly mix: FeedMix }) {
  if (mix.posts === 0) {
    return (
      <CardEmpty
        icon={ICON}
        title="Your For You shows up as you scroll it"
        description={`Open X with the extension on and ${appName} reads what it serves you.`}
      />
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="text-[32px] leading-[38px] font-semibold tracking-[-0.04em] text-fg">
          <Figure value={mix.posts} compact={false} />
        </span>
        <span className="text-[13px] leading-[18px] text-fg-muted text-pretty">{mixLine(mix)}</span>
      </div>
      <ShareBar parts={mixParts(mix)} label="Posts in your For You" />
    </div>
  )
}

/** Where the account's For You comes from over the window: people it follows, X's picks and ads, as one split bar. */
export function MixCard({
  mix,
  window,
  onRetry
}: {
  readonly mix: AsyncResult.AsyncResult<FeedMix, unknown>
  /** "Past 7 days". */
  readonly window: string
  readonly onRetry: () => void
}) {
  const render = useCallback((shown: FeedMix) => <Body mix={shown} />, [])
  return (
    <DataCard title="For You feed" line={`Posts X served you, ${window.toLowerCase()}`}>
      {AsyncResult.isFailure(mix) ?
        <LoadProblem onRetry={onRetry}>Couldn't load your For You.</LoadProblem> :
        (
          <Skeleton
            data={AsyncResult.isSuccess(mix) ? mix.value : undefined}
            sample={SAMPLE}
            label="Loading your For You"
          >
            {render}
          </Skeleton>
        )}
    </DataCard>
  )
}
