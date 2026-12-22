/**
 * The OTP input page of the UI kit catalog. One slot per digit of a verification code.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Groups, { source as groupsSource } from "../../examples/otp-input/Groups.tsx?example"
import States, { source as statesSource } from "../../examples/otp-input/States.tsx?example"
import Verify, { source as verifySource } from "../../examples/otp-input/Verify.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "OTP input",
  group: "Forms",
  order: 8,
  lead: "One slot per digit of a verification code.",
  uses: ["@ui-sdk/react/otp-input", "web-haptics"]
}

const PROPS = [
  {
    name: "groups",
    type: "readonly number[]",
    default: "[3, 3]",
    description: "Slots per group, split by a dash."
  },
  { name: "value / defaultValue", type: "string", description: "The code." },
  {
    name: "onValueCommit",
    type: "(value, details) => void",
    description: "Runs once every slot is filled. Verify here."
  },
  {
    name: "pattern",
    type: "\"digits\" | \"letters\" | \"alphanumeric\" | RegExp",
    default: "\"digits\"",
    description: "What it accepts."
  },
  { name: "aria-invalid", type: "boolean", description: "Tints every slot red." }
] as const

/**
 * Renders the OTP input page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function OTPInputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={verifySource}>
          <Verify />
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview code={groupsSource}>
          <Groups />
        </Preview>
      </Section>

      <Section title="Invalid and disabled">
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
