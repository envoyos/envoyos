import { duration, ease } from "@envoyos/ui/lib/motion"

import { CurveCard } from "../../docs/foundations-curve.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import InCss, { source as inCssSource } from "../../examples/easing/InCss.tsx?example"
import InTextMorph, { source as inTextMorphSource } from "../../examples/easing/InTextMorph.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Easing",
  group: "Motion",
  order: 2,
  lead: "Select a curve to replay it or copy its CSS value.",
  uses: ["motion"]
}

const CURVES = [
  { name: "Controls", curve: ease.swift, duration: duration.fast, use: "Switches and selection changes" },
  { name: "Overlays", curve: ease.quickOut, duration: duration.instant, use: "Menus and popovers" },
  { name: "Layout", curve: ease.snappy, duration: duration.reveal, use: "Panels changing height" },
  { name: "Sheets", curve: ease.sheet, duration: duration.slow, use: "Drawers settling into place" }
] as const

export default function EasingPage() {
  return (
    <>
      <Section title="Curves">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CURVES.map((curve) => <CurveCard key={curve.name} {...curve} />)}
        </div>
      </Section>

      <Section title="In CSS">
        <Preview code={inCssSource}>
          <InCss />
        </Preview>
      </Section>

      <Section title="In a text morph">
        <Preview height="sm" code={inTextMorphSource}>
          <InTextMorph />
        </Preview>
        <Note>
          With motion, pass transition.morph or spring.snappy from @envoyos/ui/lib/motion as the transition.
        </Note>
      </Section>
    </>
  )
}
