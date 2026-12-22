/**
 * The Progress page of the UI kit catalog. Shows how far a task has come.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Determinate, { source as determinateSource } from "../../examples/progress/Determinate.tsx?example"
import FailedStep, { source as failedStepSource } from "../../examples/progress/FailedStep.tsx?example"
import Indeterminate, { source as indeterminateSource } from "../../examples/progress/Indeterminate.tsx?example"
import SizesAndTones, { source as sizesAndTonesSource } from "../../examples/progress/SizesAndTones.tsx?example"
import Steps, { source as stepsSource } from "../../examples/progress/Steps.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Progress",
  group: "Feedback",
  order: 1,
  lead: "Shows how far a task has come.",
  uses: ["@ui-sdk/react/progress", "motion"]
}

const PROPS = [
  { name: "value", type: "number | null", description: "Progress: null is indeterminate." },
  { name: "label", type: "ReactNode", description: "Progress: visible name." },
  {
    name: "showValue",
    type: "boolean",
    default: "false",
    description: "Progress: formatted value on the right."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Progress: 4, 6 or 10px track."
  },
  {
    name: "tone",
    type: "\"ink\" | \"accent\" | \"valid\" | \"danger\" | \"neutral\"",
    default: "\"accent\"",
    description: "Progress: fill color. Ink and accent turn green when complete; danger and neutral keep theirs."
  },
  {
    name: "steps",
    type: "Step[]",
    description: "ProgressSteps: id, label, meta and status."
  }
] as const

/**
 * Renders the Progress page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ProgressPage() {
  return (
    <>
      <Section title="Steps">
        <Preview height="lg" code={stepsSource}>
          <Steps />
        </Preview>
      </Section>

      <Section title="Determinate">
        <Preview code={determinateSource}>
          <Determinate />
        </Preview>
      </Section>

      <Section title="Sizes and tones">
        <Preview code={sizesAndTonesSource}>
          <SizesAndTones />
        </Preview>
      </Section>

      <Section title="A failed step">
        <Preview height="lg" code={failedStepSource}>
          <FailedStep />
        </Preview>
      </Section>

      <Section title="Indeterminate">
        <Preview code={indeterminateSource}>
          <Indeterminate />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
