/**
 * The Motion page of the UI kit catalog. Respond immediately to input. Keep controls in place as their state changes.
 * @stability unstable
 * @since 0.0.1
 */
import { duration } from "@envoyos/ui/lib/motion"
import { useReducedMotion } from "motion/react"

import { Preview, Section } from "../../docs/kit.tsx"
import Interaction, { source as interactionSource } from "../../examples/motion/Interaction.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Motion",
  group: "Motion",
  order: 1,
  lead: "Respond immediately to input. Keep controls in place as their state changes.",
  uses: ["motion"]
}

const TIMINGS = [
  { name: "Hover", duration: "0 ms", curve: "linear", behavior: "Highlight on entry. Fade back over 150 ms." },
  {
    name: "Popup",
    duration: duration.instant * 1000 + " ms",
    curve: "quickOut",
    behavior: "Fade near the trigger."
  },
  {
    name: "Selection",
    duration: duration.fast * 1000 + " ms",
    curve: "swift",
    behavior: "Move the indicator without resizing its track."
  },
  {
    name: "Layout",
    duration: duration.reveal * 1000 + " ms",
    curve: "snappy",
    behavior: "Resize a panel to fit its content."
  }
] as const

/**
 * Renders the Motion page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function MotionPage() {
  const reduced = useReducedMotion()

  return (
    <>
      <Section title="Interaction" lead="Hover the button, focus it with Tab, then open the settings.">
        <Preview code={interactionSource}>
          <Interaction />
        </Preview>
      </Section>
      <Section title="Timing">
        <div className="overflow-x-auto rounded-xl shadow-hairline">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-bg-2/50 text-[11px] font-semibold tracking-[0.06em] text-fg-subtle uppercase">
                <th scope="col" className="h-10 px-4">Interaction</th>
                <th scope="col" className="h-10 px-4">Duration</th>
                <th scope="col" className="h-10 px-4">Curve</th>
                <th scope="col" className="h-10 px-4">Behavior</th>
              </tr>
            </thead>
            <tbody>
              {TIMINGS.map((timing) => (
                <tr key={timing.name} className="border-t border-hairline align-top">
                  <th scope="row" className="px-4 py-3 font-medium text-fg">{timing.name}</th>
                  <td className="px-4 py-3 font-mono text-[12px] text-fg-muted tabular">{timing.duration}</td>
                  <td className="px-4 py-3 font-mono text-[12px] text-fg-muted">{timing.curve}</td>
                  <td className="px-4 py-3 text-fg">{timing.behavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section
        title="Reduced motion"
        lead="Follow the device preference. Keep focus and selection visible without moving the control."
      >
        <p className="text-[13px] text-fg-muted">Reduced motion is {reduced ? "on" : "off"} on this device.</p>
      </Section>
    </>
  )
}
