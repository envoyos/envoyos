import type { FeedMix } from "@envoyos/tide-domain/feeds/Feeds"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { RankedBars, type RankedRow } from "@envoyos/tide-ui/tide/charts/ranked-bars"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { HashIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"

const ICON = <HashIcon />
const PERCENT = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })

const SAMPLE: ReadonlyArray<RankedRow> = ["A topic", "Another topic", "A third", "Everything else"].map((
  label,
  index
) => ({
  key: label,
  label,
  value: 300 - index * 80
}))

/** The account's pillars, each with its posts in the For You and its share of them; the rest as "Everything else". */
const rowsOf = (mix: FeedMix): ReadonlyArray<RankedRow> => {
  const onPillars = mix.topics.reduce((sum, topic) => sum + topic.posts, 0)
  const share = (posts: number) => `${PERCENT.format(mix.posts === 0 ? 0 : (posts / mix.posts) * 100)}% of your feed`
  return [
    ...mix.topics.map((topic) => ({
      key: topic.topic,
      label: topic.topic,
      value: topic.posts,
      detail: share(topic.posts)
    })),
    ...(mix.posts > onPillars ?
      [{ key: "other", label: "Everything else", value: mix.posts - onPillars, detail: share(mix.posts - onPillars) }] :
      [])
  ]
}

/** What the For You is about: the account's pillars and how much of the feed each takes. */
export function TopicsCard({
  mix,
  onRetry
}: {
  readonly mix: AsyncResult.AsyncResult<FeedMix, unknown>
  readonly onRetry: () => void
}) {
  const render = useCallback(
    (rows: ReadonlyArray<RankedRow>) =>
      rows.length === 0 ?
        (
          <CardEmpty
            icon={ICON}
            title="Topics show up once you have pillars"
            description="Add your account's pillars in Settings."
          />
        ) :
        <RankedBars rows={rows} label="Posts in your For You by topic" />,
    []
  )
  const data = useMemo(
    () => (AsyncResult.isSuccess(mix) ? (mix.value.topics.length === 0 ? [] : rowsOf(mix.value)) : undefined),
    [mix]
  )
  return (
    <DataCard title="Topics in your feed">
      {AsyncResult.isFailure(mix) ?
        <LoadProblem onRetry={onRetry}>Couldn't load your topics.</LoadProblem> :
        (
          <Skeleton
            data={data}
            sample={SAMPLE}
            label="Loading your topics"
          >
            {render}
          </Skeleton>
        )}
    </DataCard>
  )
}
