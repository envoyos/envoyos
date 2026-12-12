import { Button } from "@envoyos/tide-ui/button"

import { CodeBlock, Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Haptics",
  group: "Motion",
  order: 3,
  lead: "Five vibration patterns for phones that support them.",
  uses: ["web-haptics"]
}

const KINDS = [
  { name: "light", type: "12ms, 0.4", default: "Button", description: "Every button press." },
  {
    name: "selection",
    type: "8ms, 0.25",
    default: "Switch, select",
    description: "A value changed."
  },
  {
    name: "success",
    type: "preset",
    default: "Toast",
    description: "Something finished well."
  },
  {
    name: "nudge",
    type: "preset",
    default: "Destructive confirm",
    description: "Pay attention before this lands."
  },
  { name: "error", type: "preset", default: "Field error", description: "That didn't work." }
] as const

const HAPTIC_COLUMNS = ["Kind", "Pattern", "Used by", "Means"] as const

export default function HapticsPage() {
  return (
    <>
      <Section title="Try them" lead="Open this page on a phone to feel them.">
        <Preview>
          <Specimen label="light">
            <Button haptic="light">Save</Button>
          </Specimen>
          <Specimen label="selection">
            <Button variant="secondary" haptic="selection">
              Select
            </Button>
          </Specimen>
          <Specimen label="success">
            <Button variant="accent" haptic="success">
              Done
            </Button>
          </Specimen>
          <Specimen label="nudge">
            <Button variant="danger-soft" haptic="nudge">
              Delete
            </Button>
          </Specimen>
          <Specimen label="error">
            <Button variant="outline" haptic="error">
              Retry
            </Button>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Kinds">
        <PropsTable rows={KINDS} columns={HAPTIC_COLUMNS} />
        <Note>Anything a haptic says must also be visible.</Note>
      </Section>

      <Section title="Setup">
        <CodeBlock
          code={`import { HapticsProvider, useHaptics } from "@envoyos/tide-ui/haptics";

<HapticsProvider>
  <App />
</HapticsProvider>

const haptic = useHaptics();
haptic("success");`}
        />
      </Section>
    </>
  )
}
