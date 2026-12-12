import { ShareBar, type SharePart } from "../../examples/tide/charts/share-bar.tsx"
import { NicheMeter } from "../../examples/tide/feed/niche-meter.tsx"
import { type LaneTick, type TrendLane, TrendLanes } from "../../examples/tide/feed/trend-lanes.tsx"

import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Feed charts",
  group: "Feed",
  order: 1,
  lead:
    "What X shows an account: where its For You comes from, how focused its own posts are, and the trends of the day.",
  uses: ["torph", "@ui-sdk/react"]
}

const PARTS: ReadonlyArray<SharePart> = [
  { key: "followed", label: "People you follow", value: 348, slot: 1 },
  { key: "recommended", label: "Picked by X", value: 560, slot: 2 },
  { key: "promoted", label: "Ads", value: 58, slot: 3 }
]

const LATEST = [true, true, false, true, true, true, true, false, true, true, true, true, true, false, true]

const SCATTERED = [true, false, false, true, false]

const LANES: ReadonlyArray<TrendLane> = [
  {
    key: "a",
    name: "#buildinpublic",
    context: "Trending in Technology",
    promoted: false,
    from: 0.05,
    to: 0.98,
    when: "01:00 to 23:30",
    bestPosition: 1,
    times: 32
  },
  {
    key: "b",
    name: "TypeScript 7",
    context: "Technology",
    promoted: false,
    from: 0.3,
    to: 0.85,
    when: "07:00 to 20:00",
    bestPosition: 2,
    times: 19
  },
  {
    key: "c",
    name: "Ship faster",
    context: null,
    promoted: true,
    from: 0.75,
    to: 0.88,
    when: "18:00 to 21:00",
    bestPosition: 1,
    times: 4
  },
  {
    key: "d",
    name: "Vercel",
    context: "Technology",
    promoted: false,
    from: 0.85,
    to: 0.99,
    when: "20:30 to 23:45",
    bestPosition: 7,
    times: 5
  }
]
const TICKS: ReadonlyArray<LaneTick> = [
  { at: 0, label: "00:00" },
  { at: 1 / 3, label: "08:00" },
  { at: 2 / 3, label: "16:00" },
  { at: 1, label: "Now" }
]

export default function FeedChartsPage() {
  return (
    <>
      <Section
        title="Share bar"
        lead="One whole split in parts: blocks in fixed series colours with 2px between, each share printed when it fits, a legend with every number."
      >
        <Preview stage="beige" code={`<ShareBar parts={parts} label="Posts in your For You" />`}>
          <div className="w-full max-w-[560px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <ShareBar parts={PARTS} label="Example posts in a For You" />
          </div>
        </Preview>
      </Section>

      <Section
        title="Niche meter"
        lead="The share of the latest originals on the account's pillars, against X's 50, 75 and 90% marks, and each post filled (on topic) or hollow (off)."
      >
        <Preview
          stage="beige"
          height="lg"
          code={`<NicheMeter share={0.8} level="strong" onTopic={12} posts={15} latest={latest} />`}
        >
          <div className="grid w-full max-w-[760px] gap-4 sm:grid-cols-2">
            <div className="rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
              <NicheMeter share={0.8} level="strong" onTopic={12} posts={15} latest={LATEST} />
            </div>
            <div className="rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
              <NicheMeter share={0.4} level="scattered" onTopic={2} posts={5} latest={SCATTERED} />
            </div>
          </div>
        </Preview>
      </Section>

      <Section
        title="Trend lanes"
        lead="Trends on the day's time line, from first to last seen, with their best place; a promoted one in the second series colour and named so."
      >
        <Preview stage="beige" code={`<TrendLanes lanes={lanes} ticks={ticks} />`}>
          <div className="w-full max-w-[640px] rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
            <TrendLanes lanes={LANES} ticks={TICKS} />
          </div>
        </Preview>
      </Section>
    </>
  )
}
