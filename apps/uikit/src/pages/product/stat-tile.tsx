import { StatTile } from "../../examples/tide/growth/stat-tile.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { ExampleTag } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Stat tile",
  group: "Results",
  order: 0,
  lead: "One figure of a range: its value, its change against the range before, and a sparkline of the range.",
  uses: ["@tanstack/charts", "torph"]
}

const RISE = [12, 14, 13, 18, 17, 21, 24, 23, 27, 31, 30, 34]
const DIP = [40, 38, 41, 36, 33, 35, 30, 28, 29, 26, 27, 24]
const NONE: ReadonlyArray<number> = []

export default function StatTilePage() {
  return (
    <Section
      title="A row of tiles"
      lead="Growth's header: five across on a wide screen, two on a phone. Flat, a raised surface with no border."
    >
      <Preview height="md">
        <div className="flex w-full max-w-[880px] flex-col gap-3">
          <div className="flex">
            <ExampleTag />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Followers" value={4_812} change={0.064} points={RISE} against="30 days ago" />
            <StatTile label="Impressions" value={182_400} change={-0.12} points={DIP} against="the 30 days before" />
            <StatTile label="Posts published" value={18} change={0} points={RISE} against="the 30 days before" />
            <StatTile label="Profile visits" value={0} change={null} points={NONE} against="the 30 days before" />
          </div>
        </div>
      </Preview>
      <Note>
        A change is never told by colour alone: an arrow and a sign go with it. With nothing to compare (no posts in the
        range before, or not all of it read) the change is left out rather than guessed.
      </Note>
    </Section>
  )
}
