import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { Change, Figure } from "@envoyos/tide-ui/tide/figure"

import { CodeBlock, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Typography",
  group: "Basics",
  order: 2,
  lead: "Inter for everything you read and press, Inter Tight for display headlines. Tracking tightens as size grows.",
  uses: ["Inter", "Inter Tight", "JetBrains Mono"]
}

const SCALE = [
  {
    name: "Display",
    spec: "Inter Tight 500, 72/78, −1.6",
    className: "font-display text-[72px] leading-[78px] font-medium tracking-[-0.022em] text-fg",
    sample: "Make it feel right."
  },
  {
    name: "Headline",
    spec: "Inter Tight 500, 44/48, −1.35",
    className: "font-display text-[44px] leading-[48px] font-medium tracking-[-0.03em] text-fg",
    sample: "Details that matter."
  },
  {
    name: "Section",
    spec: "Inter 600, 22/28, −0.44",
    className: "text-[22px] leading-7 font-semibold tracking-[-0.02em]",
    sample: "Overview"
  },
  {
    name: "Title",
    spec: "Inter 600, 18/22, −0.26",
    className: "text-lg leading-[22px] font-semibold tracking-[-0.016em]",
    sample: "Edit profile"
  },
  {
    name: "Row",
    spec: "Inter 500, 16/20, −0.13",
    className: "text-base leading-5 font-medium tracking-[-0.008em]",
    sample: "Jane Cooper"
  },
  {
    name: "Button",
    spec: "Inter 550, 16, −0.16",
    className: "text-base font-[550] tracking-[-0.01em]",
    sample: "Save changes"
  },
  {
    name: "Body",
    spec: "Inter 400, 16/24",
    className: "text-base leading-6",
    sample: "Good interfaces get out of the way, so people can do what they came to do."
  },
  {
    name: "Caption",
    spec: "Inter 400, 14/20, muted",
    className: "text-sm leading-5 text-fg-muted",
    sample: "Updated 12 minutes ago"
  },
  {
    name: "Eyebrow",
    spec: "Inter 600, 14/20",
    className: "text-sm leading-5 font-semibold text-info",
    sample: "New"
  },
  {
    name: "Mono",
    spec: "JetBrains Mono 400, 13/20",
    className: "font-mono text-[13px] leading-5",
    sample: "0×d8dA…6045"
  }
] as const

// Each press moves to the next value, so the digits roll both up and down.
const VALUES = [4812, 5306, 4977, 12480, 9631] as const
const NUMBER_SIZES = [
  { name: "44", className: "text-[44px] leading-none font-semibold tracking-[-0.03em]" },
  { name: "28", className: "text-[28px] leading-none font-semibold tracking-[-0.02em]" },
  { name: "16", className: "text-base leading-none font-medium" }
] as const

function NumberScale() {
  const [shown, setShown] = useState({ index: 0, change: 0 })
  const next = useCallback(() =>
    setShown(({ index }) => {
      const following = (index + 1) % VALUES.length
      return { index: following, change: (VALUES[following] ?? 0) - (VALUES[index] ?? 0) }
    }), [])
  const value = VALUES[shown.index] ?? 0
  return (
    <div className="flex flex-col gap-6 rounded-2xl bg-bg p-8 shadow-hairline">
      {NUMBER_SIZES.map((size) => (
        <div key={size.name} className="flex items-baseline gap-4">
          <span className="w-8 shrink-0 font-mono text-[11px] text-fg-subtle">{size.name}</span>
          <Figure value={value} compact={false} className={size.className} />
          {size.name === "44" ? <Change value={shown.change} className="text-sm" /> : null}
        </div>
      ))}
      <Button variant="secondary" size="sm" className="self-start" onClick={next}>
        Change
      </Button>
    </div>
  )
}

export default function TypographyPage() {
  return (
    <>
      <Section title="Scale">
        <div className="flex flex-col divide-y divide-hairline rounded-2xl shadow-hairline">
          {SCALE.map((row) => (
            <div
              key={row.name}
              className="flex flex-col gap-2 px-6 py-6 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8"
            >
              <p className={`${row.className} min-w-0 text-balance`}>{row.sample}</p>
              <div className="flex shrink-0 flex-col sm:items-end">
                <span className="text-[13px] font-semibold text-fg">{row.name}</span>
                <span className="font-mono text-[11px] text-fg-subtle">{row.spec}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Numbers" lead="Tabular figures, rolling by place value as they change.">
        <NumberScale />
        <CodeBlock code={`<Figure value={4812} compact={false} />`} />
      </Section>
    </>
  )
}
