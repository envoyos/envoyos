import { useState } from "react"

import { LiftBars, type LiftRow } from "../../examples/tide/charts/lift-bars.tsx"
import { RankedBars, type RankedRow } from "../../examples/tide/charts/ranked-bars.tsx"
import { ChartFrame, TimeChart, type TimeRange } from "../../examples/tide/charts/time-chart.tsx"
import { WeekHeatmap, type WeekSlot } from "../../examples/tide/charts/week-heatmap.tsx"
import { LoadProblem } from "../../examples/tide/load-problem.tsx"
import { type DiffPart, DraftDiff } from "../../examples/tide/results/draft-diff.tsx"
import { GoalProgress } from "../../examples/tide/results/goal-progress.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Preview, Section } from "../../docs/kit.tsx"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Results charts",
  group: "Results",
  order: 1,
  lead:
    "How an account's posts did: a count over time with ranges, groups against the median, the week's busy hours, ranked shares, a goal, and a draft beside what went out.",
  uses: ["@tanstack/charts", "torph", "@ui-sdk/react"]
}

const DAY_LABEL = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" })
const DAY_TICK = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
const START = Date.UTC(2026, 9, 1)

const FOLLOWERS = Array.from({ length: 60 }, (_, index) => {
  const at = new Date(START + index * 86_400_000)
  const jump = index === 22 ? 60 : index === 41 ? 90 : 0
  return { index, at, value: 2_400 + index * 9 + Math.round(Math.sin(index) * 6), jump }
}).reduce<Array<{ value: number; label: string; tick: string; marker?: string }>>((points, day) => {
  const previous = points.at(-1)?.value ?? day.value
  const value = points.length === 0 ? day.value : previous + 9 + day.jump + Math.round(Math.sin(day.index) * 6)
  points.push({
    value,
    label: DAY_LABEL.format(day.at),
    tick: DAY_TICK.format(day.at),
    ...(day.jump > 0 ? { marker: "A post that brought follows (+14 follows)" } : {})
  })
  return points
}, [])

const RANGES: ReadonlyArray<TimeRange> = [
  { id: "7D", description: "Past 7 days", points: FOLLOWERS.slice(-7) },
  { id: "30D", description: "Past 30 days", points: FOLLOWERS.slice(-30) },
  { id: "90D", description: "Past 90 days", points: FOLLOWERS }
]

const NO_RANGES: ReadonlyArray<TimeRange> = [{ id: "90D", description: "Past 90 days", points: [] }]
const EMPTY = { title: "Your followers chart starts here", line: "A point lands each day tide sees your profile." }

const LIFTS: ReadonlyArray<LiftRow> = [
  { key: "video", label: "Video", lift: 2.2, detail: "4 posts" },
  { key: "image", label: "Images", lift: 1.3, detail: "6 posts" },
  { key: "text", label: "Text only", lift: 0.95, detail: "14 posts" },
  { key: "link", label: "Link card", lift: 0.45, detail: "3 posts" }
]

// By tag: groups with three posts or more against the median, then those with too few, greyed.
const BY_TAG: ReadonlyArray<LiftRow> = [
  { key: "howto", label: "How-to", lift: 1.6, detail: "5 posts" },
  { key: "take", label: "Take", lift: 1.1, detail: "9 posts" },
  { key: "list", label: "List", lift: 0.7, detail: "4 posts" },
  { key: "story", label: "Story", lift: null, detail: "2 posts" },
  { key: "meme", label: "Meme", lift: null, detail: "1 post" }
]

const SLOTS: ReadonlyArray<WeekSlot> = Array.from({ length: 168 }, (_, index) => {
  const weekday = Math.floor(index / 24)
  const hour = index % 24
  const peak = (at: number, width: number) => Math.exp(-((hour - at) ** 2) / (2 * width ** 2))
  const weekend = weekday === 0 || weekday === 6 ? 0.6 : 1
  return { weekday, hour, activity: (0.08 + peak(8, 1.4) * 0.7 + peak(13, 1.2) * 0.5 + peak(21, 1.8)) * weekend }
})
const BEST = [{ weekday: 2, hour: 21 }, { weekday: 4, hour: 21 }, { weekday: 1, hour: 8 }]

const COUNTRIES: ReadonlyArray<RankedRow> = [
  { key: "us", label: "United States", value: 43 },
  { key: "uk", label: "United Kingdom", value: 16 },
  { key: "in", label: "India", value: 13 },
  { key: "de", label: "Germany", value: 10 }
]
const percent = (value: number) => `${value}%`

const DIFF: ReadonlyArray<DiffPart> = [
  { kind: "same", text: "Week 9" },
  { kind: "removed", text: ": " },
  { kind: "added", text: " numbers: " },
  { kind: "same", text: "212 signups, 19 paid. " },
  { kind: "removed", text: "Changing the price " },
  { kind: "added", text: "The pricing change " },
  { kind: "same", text: "did nothing." }
]

type Basis = "posts" | "audience" | "none"

const BASES = [["posts", "Own posts"], ["audience", "Followers only"], ["none", "Nothing yet"]] as const
const CAPTIONS: Readonly<Record<Basis, string>> = {
  posts: "From your posts and when your followers are active.",
  audience: "From when your followers are active: post 20 times to see your own.",
  none: "Best times show up as you post."
}
const NO_SLOTS: ReadonlyArray<WeekSlot> = []
// Followers alone: flatter than with the account's own posts weighed in.
const AUDIENCE_SLOTS = SLOTS.map((slot) => ({ ...slot, activity: slot.activity ** 0.6 }))

function BasesDemo() {
  const [basis, setBasis] = useState<Basis>("posts")
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Example basis" options={BASES} value={basis} onChange={setBasis} />
      </DemoBar>
      <div className="flex flex-col gap-3 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
        {basis === "none" ?
          <p className="text-[14px] leading-5 text-fg-muted">{CAPTIONS.none}</p> :
          (
            <>
              <WeekHeatmap
                slots={basis === "posts" ? SLOTS : AUDIENCE_SLOTS}
                best={basis === "posts" ? BEST : NO_SLOTS}
                label="Example best times by hour"
              />
              <p className="text-[13px] leading-[18px] text-fg-muted">{CAPTIONS[basis]}</p>
            </>
          )}
      </div>
    </div>
  )
}

function TimeChartDemo() {
  const [state, control] = useDemoState()
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      <div className="rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
        {state === "error" ?
          <LoadProblem onRetry={retry}>Couldn't load your follower growth.</LoadProblem> :
          state === "loading" ?
          <TimeChart title="Followers" ranges={RANGES} loading /> :
          (
            <TimeChart
              title="Followers"
              ranges={state === "empty" ? NO_RANGES : RANGES}
              defaultRange="30D"
              empty={EMPTY}
            />
          )}
      </div>
    </div>
  )
}

export default function ResultsChartsPage() {
  return (
    <>
      <Section
        title="Time chart"
        lead="The count now (digits roll), the change over the range with an arrow and a sign, quiet range toggles. Hover or use ← → on the focused chart to read any point; ringed points are posts. Points with an `at` sit by time, not evenly."
      >
        <Preview stage="beige" height="xl" code={`<TimeChart title="Followers" ranges={ranges} defaultRange="30D" />`}>
          <TimeChartDemo />
        </Preview>
        <Preview stage="beige" code={`<ChartFrame height={160} title="Not enough to draw yet" />`}>
          <div className="w-full max-w-[480px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <ChartFrame height={160} title="The curve starts with the next capture" line="Example frame" />
          </div>
        </Preview>
      </Section>

      <Section
        title="Lift bars"
        lead="Groups against the median on a log scale (double and half read the same length): the accent above, grey below, the difference in words."
      >
        <Preview stage="beige" code={`<LiftBars rows={rows} label="Impressions by media against your median" />`}>
          <div className="w-full max-w-[520px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <LiftBars rows={LIFTS} label="Impressions by media against your median" />
          </div>
        </Preview>
      </Section>

      <Section
        title="By tag"
        lead="What works by tag: one block per dimension, groups against the median best first, and groups with fewer than three posts greyed as too few, with their count."
      >
        <Preview stage="beige" code={`<LiftBars rows={rows} label="Impressions by format against your median" />`}>
          <div className="flex w-full max-w-[520px] flex-col gap-1.5 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <h3 className="text-[13px] leading-[18px] font-semibold text-fg-muted">Format</h3>
            <LiftBars rows={BY_TAG} label="Example impressions by format against your median" className="-mx-2" />
          </div>
        </Preview>
      </Section>

      <Section
        title="Best times and their basis"
        lead="Growth's heatmap says what it was made from: the account's own posts weighted by its followers' hours, its followers alone until it has posted 20 times, or nothing yet."
      >
        <Preview stage="beige" height="lg">
          <BasesDemo />
        </Preview>
      </Section>

      <Section
        title="Week heatmap"
        lead="An audience's hours across the week in five steps of one hue, the best times numbered. One tab stop; arrow keys move, the line under it reads the hour."
      >
        <Preview stage="beige" height="lg" code={`<WeekHeatmap slots={slots} best={best} label="Audience activity" />`}>
          <div className="w-full max-w-[560px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <WeekHeatmap slots={SLOTS} best={BEST} label="Example audience activity by hour" />
          </div>
        </Preview>
      </Section>

      <Section title="Ranked bars" lead="Shares of one kind of thing, largest first, one colour, the value at the end.">
        <Preview stage="beige" code={`<RankedBars rows={rows} label="Audience by country" format={percent} />`}>
          <div className="w-full max-w-[420px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <RankedBars rows={COUNTRIES} label="Example audience by country" format={percent} />
          </div>
        </Preview>
      </Section>

      <Section
        title="Goal progress"
        lead="Where the account is against its target, the pace needed, and on track or behind in words."
      >
        <Preview
          stage="beige"
          code={`<GoalProgress current={3412} target={5000} done={0.24} by="28 Feb" neededPerDay={20} onTrack={false} />`}
        >
          <div className="grid w-full max-w-[720px] gap-4 sm:grid-cols-2">
            <div className="rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
              <GoalProgress current={3_412} target={5_000} done={0.24} by="28 Feb" neededPerDay={20} onTrack={false} />
            </div>
            <div className="rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
              <GoalProgress current={4_700} target={5_000} done={0.85} by="28 Feb" neededPerDay={4} onTrack />
            </div>
          </div>
        </Preview>
      </Section>

      <Section
        title="Draft diff"
        lead="The draft beside what went out: cut words struck through, added words underlined."
      >
        <Preview stage="beige" code={`<DraftDiff parts={diffWords(draft, posted)} />`}>
          <DraftDiff parts={DIFF} className="w-full max-w-[720px]" />
        </Preview>
      </Section>
    </>
  )
}
