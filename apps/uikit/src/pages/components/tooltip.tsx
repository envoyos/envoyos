/**
 * The Tooltip page of the UI kit catalog. A short label shown on hover or focus.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Avatars, { source as avatarsSource } from "../../examples/tooltip/Avatars.tsx?example"
import Basic, { source as basicSource } from "../../examples/tooltip/Basic.tsx?example"
import CopyFeedback, { source as copyFeedbackSource } from "../../examples/tooltip/CopyFeedback.tsx?example"
import LongText, { source as longTextSource } from "../../examples/tooltip/LongText.tsx?example"
import Shortcut, { source as shortcutSource } from "../../examples/tooltip/Shortcut.tsx?example"
import Sides, { source as sidesSource } from "../../examples/tooltip/Sides.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Tooltip",
  group: "Overlays",
  order: 6,
  lead: "A short label shown on hover or focus.",
  uses: ["@ui-sdk/react/tooltip"]
}

const PROPS = [
  {
    name: "delay",
    type: "number",
    default: "450",
    description: "Milliseconds the pointer rests before it opens."
  },
  {
    name: "closeDelay",
    type: "number",
    default: "80",
    description: "Grace period after the pointer leaves."
  },
  {
    name: "shortcut",
    type: "string",
    description: "A key hint like \"mod+k\"."
  },
  {
    name: "closeOnPress",
    type: "boolean",
    default: "true",
    description: "False keeps it open so the text can change, like Copied."
  },
  {
    name: "toggleable",
    type: "boolean",
    default: "false",
    description: "Press to show on touch screens, for info buttons."
  },
  {
    name: "side",
    type: "Side",
    default: "\"top\"",
    description: "On TooltipContent: preferred side."
  },
  {
    name: "arrow / showShortcut",
    type: "boolean",
    default: "false",
    description: "On TooltipContent."
  }
] as const

/**
 * Renders the Tooltip page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TooltipPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="With a shortcut">
        <Preview code={shortcutSource}>
          <Shortcut />
        </Preview>
      </Section>

      <Section title="Sides and arrow">
        <Preview code={sidesSource}>
          <Sides />
        </Preview>
      </Section>

      <Section title="On avatars">
        <Preview code={avatarsSource}>
          <Avatars />
        </Preview>
      </Section>

      <Section
        title="Long text"
        lead="Explain what the trigger does not already say. A tooltip that repeats its button's text adds nothing."
      >
        <Preview code={longTextSource}>
          <LongText />
        </Preview>
      </Section>

      <Section title="Feedback in place">
        <Preview code={copyFeedbackSource}>
          <CopyFeedback />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
