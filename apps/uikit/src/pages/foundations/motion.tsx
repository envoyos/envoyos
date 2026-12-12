import { Button } from "@envoyos/ui/button"
import { duration } from "@envoyos/ui/lib/motion"
import { MorphHeight } from "@envoyos/ui/morph"
import { Switch } from "@envoyos/ui/switch"
import { useReducedMotion } from "motion/react"
import { useState } from "react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Motion",
  group: "Motion",
  order: 1,
  lead: "Respond immediately to input. Keep controls in place as their state changes.",
  uses: ["motion"]
}

const timings = [
  { name: "Hover", default: "linear", type: "0 ms", description: "Highlight on entry. Fade back over 150 ms." },
  { name: "Popup", default: "quickOut", type: duration.instant * 1000 + " ms", description: "Fade near the trigger." },
  {
    name: "Selection",
    default: "swift",
    type: duration.fast * 1000 + " ms",
    description: "Move the indicator without resizing its track."
  },
  {
    name: "Layout",
    default: "snappy",
    type: duration.morph * 1000 + " ms",
    description: "Resize a panel to fit its content."
  }
]

export default function MotionPage() {
  const [expanded, setExpanded] = useState(false)
  const reduced = useReducedMotion()

  return (
    <>
      <Section title="Interaction" lead="Hover the button, focus it with Tab, then open the settings.">
        <Preview>
          <div className="w-full max-w-sm rounded-lg bg-panel shadow-card">
            <div className="flex items-center justify-between gap-3 p-3 text-[13px] font-medium">
              Notifications
              <Button
                variant="secondary"
                aria-expanded={expanded}
                aria-controls="delivery"
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? "Done" : "Configure"}
              </Button>
            </div>
            <MorphHeight>
              <div id="delivery" hidden={!expanded} className="border-t border-hairline p-3 text-[13px]">
                <label className="flex items-center justify-between gap-2">
                  Email updates
                  <Switch size="sm" defaultChecked />
                </label>
              </div>
            </MorphHeight>
          </div>
        </Preview>
      </Section>
      <Section title="Timing">
        <PropsTable columns={["Interaction", "Duration", "Curve", "Behavior"]} rows={timings} />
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
