import { duration, ease } from "@envoyos/ui/lib/motion"

import { CurveCard } from "../../docs/foundations-curve.tsx"
import { CodeBlock, Section } from "../../docs/kit.tsx"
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
  { name: "Layout", curve: ease.snappy, duration: duration.morph, use: "Panels changing height" },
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
        <CodeBlock
          code={`<div className="transition-[height] duration-200 ease-snappy" />

.panel {
  transition: height 200ms var(--ease-snappy);
}`}
        />
      </Section>

      <Section title="In motion and torph">
        <CodeBlock
          code={`import { ease, spring, transition } from "@envoyos/ui/lib/motion";

<motion.div animate={{ height }} transition={transition.morph} />
<motion.span layout transition={spring.snappy} />
<TextMorph ease={ease.snappy}>{label}</TextMorph>`}
        />
      </Section>
    </>
  )
}
