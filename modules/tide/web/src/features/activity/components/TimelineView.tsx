import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { ActivityKind } from "@envoyos/tide-domain/activity/Activity"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { Button } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { SessionBlock } from "@envoyos/tide-ui/tide/activity/session-block"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { FunnelIcon, MousePointerIcon } from "lucide-react"
import { Fragment, useMemo } from "react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { WindowList } from "../../../components/WindowList.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { usePaged } from "../../../hooks/usePaged.ts"
import { SAMPLE_SESSION } from "../../../lib/samples.ts"
import { sessionsAtom, timelinePages } from "../atoms/activity.ts"
import { clickRuns, groupBySession, type SessionGroup, type TimelineLine, timelineLines } from "../model/sessions.ts"
import { LinkedActivityRow } from "./ActivityLinks.tsx"

const CURSOR = <MousePointerIcon />
const FUNNEL = <FunnelIcon />

const SAMPLE_ROWS = [0, 1, 2, 3].map((n) => (
  <li key={n} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-start gap-3 py-3">
    <span className="size-8 rounded-[10px]" />
    <span className="flex flex-col gap-1">
      <span className="h-5 w-3/5">Liked a post by someone</span>
      <span className="h-[18px] w-4/5">The opening words of the post it was about</span>
    </span>
    <span className="h-5 w-10">00:00</span>
  </li>
))
const SAMPLE_BLOCK = <SessionBlock session={SAMPLE_SESSION}>{SAMPLE_ROWS}</SessionBlock>
const SAMPLE = (
  <div className="flex flex-col gap-3">
    <span className="h-6 w-24">Today</span>
    {SAMPLE_BLOCK}
  </div>
)

const keyOf = (line: TimelineLine) => line.key

function Events({ group }: { readonly group: SessionGroup }) {
  return clickRuns(group.items).map(({ first, repeats }) => (
    <Fragment key={`${first.at.epochMilliseconds}-${first.kind}`}>
      <LinkedActivityRow item={first} />
      {repeats.length > 0 && (
        <li className="pb-2">
          <details>
            <summary className="cursor-pointer py-1 ps-11 text-[13px] text-accent">
              {repeats.length} more {repeats.length === 1 ? "click" : "clicks"} here
            </summary>
            <ul>
              {repeats.map((item) => <LinkedActivityRow key={item.at.epochMilliseconds} item={item} />)}
            </ul>
          </details>
        </li>
      )}
    </Fragment>
  ))
}

function Loose({ group }: { readonly group: SessionGroup }) {
  return (
    <section
      aria-label="Outside a session"
      className="rounded-[14px] bg-bg px-4 shadow-card sm:px-5 dark:bg-bg-2"
    >
      <ul className="[&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
        <Events group={group} />
      </ul>
    </section>
  )
}

function Line({ line }: { readonly line: TimelineLine }) {
  if (line._tag === "Day") {
    return <h2 className="px-0.5 pt-3 text-[15px] leading-5 font-semibold text-fg">{line.label}</h2>
  }
  const { group } = line
  return group.session === null ?
    <Loose group={group} /> :
    (
      <SessionBlock session={group.session}>
        <Events group={group} />
      </SessionBlock>
    )
}

const renderLine = (line: TimelineLine) => <Line line={line} />

/**
 * Everything one account did on X, newest first, by day and then by session: each session's summary over its rows.
 * Older pages load as the reader nears the end.
 */
export function TimelineView({
  account,
  kinds,
  timeZone,
  onShowEverything
}: {
  readonly account: AccountId
  readonly kinds: ReadonlyArray<ActivityKind> | undefined
  readonly timeZone: string
  readonly onShowEverything: () => void
}) {
  const now = useNow(60_000)
  const query = JSON.stringify(kinds === undefined ? { account } : { account, kinds: kinds.join(",") })
  const list = usePaged(timelinePages.pages, timelinePages.page, query)
  const sessions = useAtomValue(sessionsAtom(account))
  const retrySessions = useAtomRefresh(sessionsAtom(account))

  const lines = useMemo(
    () =>
      list.items === undefined || !AsyncResult.isSuccess(sessions) ?
        undefined :
        timelineLines(groupBySession(list.items, sessions.value.items), now, timeZone),
    [list.items, now, sessions, timeZone]
  )
  const showAll = useMemo(
    () => <Button variant="secondary" onClick={onShowEverything}>Show everything</Button>,
    [onShowEverything]
  )

  if (list.failed || AsyncResult.isFailure(sessions)) {
    return <LoadProblem onRetry={list.failed ? list.retry : retrySessions}>Couldn't load your activity.</LoadProblem>
  }
  if (lines === undefined) {
    return <Skeleton loading label="Loading your activity">{SAMPLE}</Skeleton>
  }
  if (lines.length === 0) {
    return kinds === undefined ?
      (
        <Empty
          icon={CURSOR}
          title="Nothing captured yet"
          description="Browse X with the extension on, and what you read and do shows up here."
        />
      ) :
      <Empty icon={FUNNEL} title="No activity matches these filters" actions={showAll} />
  }
  return (
    <div className="flex flex-col gap-3">
      <WindowList items={lines} keyOf={keyOf} estimate={360} render={renderLine} label="Sessions" />
      <ListFooter list={list} loading={SAMPLE_BLOCK_LOADING} problem="Couldn't load older activity." />
    </div>
  )
}

const SAMPLE_BLOCK_LOADING = <Skeleton loading label="Loading older activity">{SAMPLE_BLOCK}</Skeleton>
