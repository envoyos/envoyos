import type { FeedMix } from "@envoyos/tide-domain/feeds/Feeds"
import { Avatar } from "@envoyos/tide-ui/avatar"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { RankedBars, type RankedRow } from "@envoyos/tide-ui/tide/charts/ranked-bars"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PersonAvatar } from "@envoyos/tide-ui/tide/results/person-row"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { MegaphoneIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"

const ICON = <MegaphoneIcon />

const SAMPLE: ReadonlyArray<RankedRow> = ["Someone", "Someone else", "A third", "A fourth", "A fifth", "A sixth"].map((
  label,
  index
) => ({
  key: label,
  label,
  value: 40 - index * 10,
  leading: <Avatar name={label} size="sm" className="size-8" />,
  detail: "@someone"
}))

const rowsOf = (mix: FeedMix): ReadonlyArray<RankedRow> =>
  mix.pushed.map(({ person, posts }) => ({
    key: person.id,
    label: person.name,
    value: posts,
    detail: `@${person.handle}`,
    leading: <PersonAvatar person={person} pixels={32} />
  }))

/** The accounts X put in the For You most over the window, with how many of their posts it served. */
export function PushedCard({
  mix,
  onRetry
}: {
  readonly mix: AsyncResult.AsyncResult<FeedMix, unknown>
  readonly onRetry: () => void
}) {
  const render = useCallback(
    (rows: ReadonlyArray<RankedRow>) =>
      rows.length === 0 ?
        <CardEmpty icon={ICON} title="Nobody stands out yet" /> :
        <RankedBars rows={rows} label="Accounts X served most, by posts" />,
    []
  )
  const data = useMemo(() => (AsyncResult.isSuccess(mix) ? rowsOf(mix.value) : undefined), [mix])
  return (
    <DataCard title="Most frequent accounts" line="By appearances in your feed">
      {AsyncResult.isFailure(mix) ?
        <LoadProblem onRetry={onRetry}>Couldn't load the accounts X pushes.</LoadProblem> :
        (
          <Skeleton
            data={data}
            sample={SAMPLE}
            label="Loading the accounts X pushes"
          >
            {render}
          </Skeleton>
        )}
    </DataCard>
  )
}
