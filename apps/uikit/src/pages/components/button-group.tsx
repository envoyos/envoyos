/**
 * The Button group page of the UI kit catalog. Buttons joined into one control.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/button-group/Basic.tsx?example"
import DeployButton, { source as deployButtonSource } from "../../examples/button-group/DeployButton.tsx?example"
import JoinedFills, { source as joinedFillsSource } from "../../examples/button-group/JoinedFills.tsx?example"
import Spaced, { source as spacedSource } from "../../examples/button-group/Spaced.tsx?example"
import SplitButton, { source as splitButtonSource } from "../../examples/button-group/SplitButton.tsx?example"
import Stepper, { source as stepperSource } from "../../examples/button-group/Stepper.tsx?example"
import Vertical, { source as verticalSource } from "../../examples/button-group/Vertical.tsx?example"
import WeekPager, { source as weekPagerSource } from "../../examples/button-group/WeekPager.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Button group",
  group: "Actions",
  order: 2,
  lead: "Buttons joined into one control."
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which way the buttons join."
  },
  {
    name: "attached",
    type: "boolean",
    default: "true",
    description: "Join the buttons, or space them 8px apart."
  },
  {
    name: "ButtonGroupSeparator",
    type: "component",
    description: "A divider for buttons that share a fill."
  },
  {
    name: "ButtonGroupText",
    type: "component",
    description: "A static cell, like a unit or a value."
  }
] as const

/**
 * Renders the Button group page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ButtonGroupPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Split button">
        <Preview code={splitButtonSource}>
          <SplitButton />
        </Preview>
        <Preview code={deployButtonSource}>
          <DeployButton />
        </Preview>
      </Section>

      <Section title="Joined fills">
        <Preview code={joinedFillsSource}>
          <JoinedFills />
        </Preview>
        <Preview code={weekPagerSource}>
          <WeekPager />
        </Preview>
      </Section>

      <Section title="Stepper">
        <Preview code={stepperSource}>
          <Stepper />
        </Preview>
      </Section>

      <Section title="Orientation">
        <Preview height="lg" code={verticalSource}>
          <Vertical />
        </Preview>
        <Preview code={spacedSource}>
          <Spaced />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="dont">
          Don't join buttons of different variants, except a split button. The shape stops reading as one.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
