import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Empty } from "@envoyos/tide-ui/empty"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { TimeChart } from "@envoyos/tide-ui/tide/charts/time-chart"
import { WeekHeatmap } from "@envoyos/tide-ui/tide/charts/week-heatmap"
import { StatTile } from "@envoyos/tide-ui/tide/growth/stat-tile"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ClockIcon, TrendingUpIcon } from "lucide-react"
import { type ReactNode, useCallback, useId, useMemo } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { scopedGrowthAtom } from "../atoms/growth.ts"
import { DailyActivity } from "../components/DailyActivity.tsx"
import { GoalCards } from "../components/GoalCards.tsx"
import { HealthBanners } from "../components/HealthBanners.tsx"
import { TopPostsTable } from "../components/TopPostsTable.tsx"
import { type DayPoint, type GrowthView, growthView, type RangeDays, RANGES, type Stat } from "../model/growth.ts"
import type { GrowthSearch } from "../model/search.ts"

const DAY = 86_400_000
const CHART_HEIGHT = 260
const ICON = <TrendingUpIcon />
const CLOCK = <ClockIcon />
const CHART_EMPTY = {
  title: "No follower history yet",
  line: "Open your X profile on another day to compare follower counts."
}

// The shape the skeleton is measured from while Growth loads: a flat month.
const flat = (days: number): ReadonlyArray<DayPoint> =>
  Array.from({ length: days }, (_, index) => ({ day: index * DAY, value: 100 + (index % 3) }))
const SAMPLE_STAT: Stat = { value: 1000, change: 0.1, points: flat(30) }
const SAMPLE: GrowthView = {
  activity: flat(7).map((point) => ({
    day: point.day,
    coverage: new Map(),
    accountCount: 1,
    metrics: new Map([
      ["Displayed", 100],
      ["Fav", 10],
      ["Reply", 2],
      ["Follow", 3],
      ["Retweet", 2],
      ["ReplyCreate", 4],
      ["TweetCreate", 1]
    ])
  })),
  engagementRate: 0.02,
  limited: false,
  followers: SAMPLE_STAT,
  posts: { impressions: SAMPLE_STAT, engagements: SAMPLE_STAT, profileVisits: SAMPLE_STAT, posts: SAMPLE_STAT },
  week: {
    slots: Array.from(
      { length: 168 },
      (_, index) => ({ weekday: Math.floor(index / 24), hour: index % 24, activity: 1 })
    ),
    best: []
  },
  top: []
}

const LABELS: Readonly<Record<RangeDays, string>> = { 7: "7 days", 30: "30 days", 90: "90 days" }

function RangePicker({ days, onDays }: { readonly days: RangeDays; readonly onDays: (days: RangeDays) => void }) {
  const change = useCallback((value: string | null) => {
    const picked = RANGES.find((range) => String(range) === value)
    if (picked !== undefined) onDays(picked)
  }, [onDays])
  return (
    <SegmentedControl size="sm" value={String(days)} onValueChange={change} aria-label="Range">
      {RANGES.map((range) => (
        <SegmentedControlItem key={range} value={String(range)} className="px-2.5 text-[13px]">
          {LABELS[range]}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

function Section(
  { title, line, children }: { readonly title: string; readonly line?: string; readonly children: ReactNode }
) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-4 rounded-2xl border border-divider bg-bg-2 p-4 sm:p-5"
    >
      <header className="flex flex-col gap-0.5">
        <h2 id={id} className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-fg">{title}</h2>
        {line === undefined ? null : <p className="text-[14px] leading-5 text-fg-muted">{line}</p>}
      </header>
      {children}
    </section>
  )
}

const values = (points: ReadonlyArray<DayPoint>) => points.map((point) => point.value)

/**
 * Growth's Overview, Typefully's Analyze for the accounts shown: five figures for the range (followers, impressions, engagements,
 * posts published, profile visits) with their change and a sparkline, followers over time, the audience's best hours,
 * and the posts that reached furthest, and each account's follower goal. 7, 30 or 90 days, from the URL.
 */
export function GrowthScreen(
  { search, onSearch }: { readonly search: GrowthSearch; readonly onSearch: (search: GrowthSearch) => void }
) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const settings = useAtomValue(settingsAtom)
  const reads = useAtomValue(scopedGrowthAtom)
  const retry = useAtomRefresh(scopedGrowthAtom)
  const now = useNow(60_000)
  const days = search.days ?? 7
  const verified = AsyncResult.isSuccess(accounts) ? accounts.value.filter((a) => a.verifiedAt !== null) : []
  const picked = verified.some((a) => a.id === search.account) ? search.account : undefined
  const accountsMenu = [["all", "All accounts"], ...verified.map((a) => [a.id, "@" + a.handle] as const)] as const
  const pick = useCallback((account: string) => {
    onSearch({ ...(days === 7 ? {} : { days }), ...(account !== "all" ? { account } : {}) })
  }, [days, onSearch])
  const setDays = useCallback(
    (next: RangeDays) => onSearch({ ...(picked ? { account: picked } : {}), ...(next === 7 ? {} : { days: next }) }),
    [onSearch, picked]
  )
  const picker = useMemo(() => <RangePicker days={days} onDays={setDays} />, [days, setDays])

  const view = useMemo(
    () =>
      AsyncResult.isSuccess(reads)
        ? growthView(picked ? reads.value.filter((row) => row.accountId === picked) : reads.value, days, now)
        : undefined,
    [days, now, reads, picked]
  )
  const timeZone = AsyncResult.isSuccess(settings) ? settings.value.timeZone : "UTC"

  if (AsyncResult.isFailure(reads)) {
    return <LoadProblem onRetry={retry}>Couldn't load your growth.</LoadProblem>
  }
  if (AsyncResult.isSuccess(accounts) && AsyncResult.isSuccess(reads) && reads.value.length === 0) {
    return (
      <Empty
        icon={ICON}
        title="Growth starts with your analytics"
        description="Open your X profile and analytics with the extension enabled."
        className="py-16"
      />
    )
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {verified.length > 1
          ? <ChoiceSelect label="Overview account" value={picked ?? "all"} choices={accountsMenu} onChange={pick} />
          : <h2 className="text-[18px] font-bold">{verified[0] ? `@${verified[0].handle}` : "Overview"}</h2>}
        {picker}
      </div>
      <Skeleton data={view} sample={SAMPLE} label="Loading your growth">
        {(shown: GrowthView) => <GrowthBody view={shown} days={days} timeZone={timeZone} />}
      </Skeleton>
      <HealthBanners picked={picked} />
      <GoalCards picked={picked} timeZone={timeZone} />
    </>
  )
}

const dayFormat = (timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" })
const tickFormat = (timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" })

function GrowthBody(
  { view, days, timeZone }: { readonly view: GrowthView; readonly days: RangeDays; readonly timeZone: string }
) {
  const against = `the ${LABELS[days]} before`
  const followerRanges = useMemo(() => {
    const long = dayFormat(timeZone)
    const short = tickFormat(timeZone)
    return [{
      id: String(days),
      description: `Past ${LABELS[days]}`,
      points: (view.followers?.points ?? []).map((point) => ({
        value: point.value,
        label: long.format(point.day),
        tick: short.format(point.day)
      }))
    }]
  }, [days, timeZone, view.followers])
  const { posts } = view

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <DailyActivity rows={view.activity} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Posts published in the last {LABELS[days]}</h2>
        {view.engagementRate !== null && (
          <span className="text-sm text-fg-muted">
            Engagement rate <strong className="text-fg tabular">{(100 * view.engagementRate).toFixed(2)}%</strong>
          </span>
        )}
      </div>
      {view.limited && (
        <p className="text-sm text-fg-muted">Showing up to 100 recent posts per account. Totals may be partial.</p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label="Impressions"
          value={posts.impressions.value}
          change={posts.impressions.change}
          points={values(posts.impressions.points)}
          against={against}
        />
        <StatTile
          label="Engagements"
          value={posts.engagements.value}
          change={posts.engagements.change}
          points={values(posts.engagements.points)}
          against={against}
        />
        <StatTile
          label="Posts published"
          value={posts.posts.value}
          change={posts.posts.change}
          points={values(posts.posts.points)}
          against={against}
        />
        <StatTile
          label="Profile visits"
          value={posts.profileVisits.value}
          change={posts.profileVisits.change}
          points={values(posts.profileVisits.points)}
          against={against}
        />
      </div>

      <div className="grid min-w-0 items-stretch gap-5 xl:grid-cols-2">
        <TimeChart
          key={days}
          title="Followers"
          ranges={followerRanges}
          height={CHART_HEIGHT}
          empty={CHART_EMPTY}
          // The y axis's labels sit left of the plot; on a phone they would leave the screen.
          className="min-w-0 rounded-2xl border border-divider bg-bg-2 p-5"
        />

        <Section
          title="Best times"
          line={`Likes by hour over 28 days in ${timeZone}`}
        >
          {view.week.slots.length === 0 ?
            (
              <CardEmpty
                icon={CLOCK}
                title="Best times show up with your analytics"
                description="Open your analytics on X with the extension on."
              />
            ) :
            <WeekHeatmap slots={view.week.slots} best={view.week.best} label="Your audience's activity by hour" />}
        </Section>
      </div>
      <Section title="Top posts" line={`By impressions on posts published in the last ${LABELS[days]}`}>
        {view.top.length === 0 ?
          <p className="text-[14px] text-fg-muted">No posts in the past {LABELS[days]}.</p> :
          <TopPostsTable rows={view.top} />}
      </Section>
    </div>
  )
}
