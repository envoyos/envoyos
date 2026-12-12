import type { SourceStat } from "@envoyos/tide-domain/suggestions/SourceStats"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/tide-ui/table"
import { liftWords } from "@envoyos/tide-ui/tide/charts/lift-bars"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { InboxIcon } from "lucide-react"
import { useCallback } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { KINDS, SOURCES } from "../model/byTag.ts"

const ICON = <InboxIcon />

// The shape the skeleton is measured from: three rows.
const SAMPLE: ReadonlyArray<SourceStat> = (["cycle", "ask", "window"] as const).map((source) => ({
  kind: "reply",
  source,
  created: 10,
  posted: 4,
  skipped: 3,
  expired: 3,
  withdrawn: 0,
  medianRelativeImpressions: 1.2
}))

function Body({ stats, days }: { readonly stats: ReadonlyArray<SourceStat>; readonly days: string }) {
  if (stats.length === 0) {
    return <CardEmpty icon={ICON} title={`No suggestions in the last ${days} days`} />
  }
  return (
    <Table layout="stack" aria-label="Suggestions by where they came from">
      <TableHeader>
        <TableRow>
          <TableHead>From</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead numeric>Made</TableHead>
          <TableHead numeric>Posted</TableHead>
          <TableHead numeric>Skipped</TableHead>
          <TableHead numeric>Expired</TableHead>
          <TableHead numeric>Reach</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {stats.map((stat) => (
          <TableRow key={`${stat.source}:${stat.kind}`}>
            <TableCell className="font-medium text-fg">{SOURCES[stat.source]}</TableCell>
            <TableCell label="Kind" className="text-fg-muted">{KINDS[stat.kind]}</TableCell>
            <TableCell numeric label="Made">{stat.created}</TableCell>
            <TableCell numeric label="Posted">{stat.posted}</TableCell>
            <TableCell numeric label="Skipped">{stat.skipped}</TableCell>
            <TableCell numeric label="Expired">{stat.expired}</TableCell>
            <TableCell
              numeric
              label="Reach"
              className={stat.medianRelativeImpressions === null ? "text-fg-subtle" : ""}
            >
              {stat.medianRelativeImpressions === null ? "–" : liftWords(stat.medianRelativeImpressions)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * Where the account's suggestions came from (your agent, Ask, reply windows, you, tide) and what became of them, by
 * kind: made, posted, skipped and expired, and how the posted ones reached against the median.
 */
export function SourcesCard({ sources, days, onRetry }: {
  readonly sources: AsyncResult.AsyncResult<ReadonlyArray<SourceStat>, unknown>
  readonly days: string
  readonly onRetry: () => void
}) {
  const data = AsyncResult.isSuccess(sources) ? sources.value : undefined
  const render = useCallback((shown: ReadonlyArray<SourceStat>) => <Body stats={shown} days={days} />, [days])
  return (
    <DataCard title="By source" line={`What became of suggestions, last ${days} days. Reach is against your median.`}>
      {AsyncResult.isFailure(sources) ?
        <LoadProblem onRetry={onRetry}>Couldn't load where suggestions came from.</LoadProblem> :
        <Skeleton data={data} sample={SAMPLE} label="Loading where suggestions came from">{render}</Skeleton>}
    </DataCard>
  )
}
