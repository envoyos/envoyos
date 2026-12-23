/**
 * The Input group page of the UI kit catalog. Icons, text and buttons inside one input.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { TextLink } from "../../docs/text-link.tsx"
import IconClear, { source as iconClearSource } from "../../examples/input-group/IconClear.tsx?example"
import InviteButton, { source as inviteButtonSource } from "../../examples/input-group/InviteButton.tsx?example"
import PrefixSizes, { source as prefixSizesSource } from "../../examples/input-group/PrefixSizes.tsx?example"
import ShareLink, { source as shareLinkSource } from "../../examples/input-group/ShareLink.tsx?example"
import States, { source as statesSource } from "../../examples/input-group/States.tsx?example"
import Suffix, { source as suffixSource } from "../../examples/input-group/Suffix.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Input group",
  group: "Forms",
  order: 2,
  lead: "Icons, text and buttons inside one input.",
  uses: ["@ui-sdk/react/input"]
}

const PROPS = [
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "On InputGroup: matches Input sizes."
  },
  {
    name: "InputGroupInput",
    type: "component",
    description: "A bare input that fills the remaining width."
  },
  {
    name: "InputAddon",
    type: "component",
    description: "Quiet text, like a unit after a number."
  },
  { name: "InputIcon", type: "component", description: "A leading icon that darkens on focus." },
  {
    name: "InputClear",
    type: "component",
    description: "Pops in while there is text; empties and refocuses the input."
  }
] as const

/**
 * Renders the Input group page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function InputGroupPage() {
  return (
    <>
      <Section title="Suffix">
        <Preview code={suffixSource}>
          <Suffix />
        </Preview>
      </Section>

      <Section title="Icon and clear">
        <Preview height="lg" code={iconClearSource}>
          <IconClear />
        </Preview>
      </Section>

      <Section title="With a button">
        <Preview height="lg" code={inviteButtonSource}>
          <InviteButton />
        </Preview>
        <Note>
          To check that an address is a valid email, validate the form with Effect Schema, as the{" "}
          <TextLink section="components" slug="form">Form</TextLink> page shows.
        </Note>
        <Preview code={shareLinkSource}>
          <ShareLink />
        </Preview>
      </Section>

      <Section title="Prefix and sizes">
        <Preview code={prefixSizesSource}>
          <PrefixSizes />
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
