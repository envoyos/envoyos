/**
 * The Password input page of the UI kit catalog. An input with a show and hide toggle.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/password-input/Basic.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/password-input/Sizes.tsx?example"
import States, { source as statesSource } from "../../examples/password-input/States.tsx?example"
import StrengthRules, { source as strengthRulesSource } from "../../examples/password-input/StrengthRules.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Password input",
  group: "Forms",
  order: 6,
  lead: "An input with a show and hide toggle.",
  uses: ["@ui-sdk/react/password-input"]
}

const PROPS = [
  {
    name: "visible / defaultVisible",
    type: "boolean",
    default: "false",
    description: "Whether the text shows."
  },
  {
    name: "onVisibleChange",
    type: "(visible, details) => void",
    description: "Runs when visibility changes."
  },
  {
    name: "autoComplete",
    type: "\"current-password\" | \"new-password\" | string",
    description: "Tells password managers what to fill."
  },
  { name: "size", type: "\"sm\" | \"md\" | \"lg\"", default: "\"md\"", description: "Matches Input." },
  { name: "placeholder / id", type: "string", description: "Passed to the inner input." }
] as const

/**
 * Renders the Password input page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function PasswordInputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="With strength rules">
        <Preview height="lg" code={strengthRulesSource}>
          <StrengthRules />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
