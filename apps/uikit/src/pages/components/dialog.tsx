/**
 * The Dialog page of the UI kit catalog. A modal tray for focused tasks.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { TextLink } from "../../docs/text-link.tsx"
import AsSheet, { source as asSheetSource } from "../../examples/dialog/AsSheet.tsx?example"
import AsyncClose, { source as asyncCloseSource } from "../../examples/dialog/AsyncClose.tsx?example"
import Basic, { source as basicSource } from "../../examples/dialog/Basic.tsx?example"
import Form, { source as formSource } from "../../examples/dialog/Form.tsx?example"
import LongContent, { source as longContentSource } from "../../examples/dialog/LongContent.tsx?example"
import Steps, { source as stepsSource } from "../../examples/dialog/Steps.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Dialog",
  group: "Overlays",
  order: 1,
  lead: "A modal tray for focused tasks.",
  uses: ["@ui-sdk/react/dialog", "motion"]
}

const PROPS = [
  {
    name: "presentation",
    type: "\"dialog\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "Sheet on small touch screens, centered elsewhere."
  },
  {
    name: "dismissible",
    type: "boolean",
    default: "true",
    description: "Escape, outside press and swipe can close it."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "true",
    description: "On DialogContent: the corner close button."
  },
  {
    name: "morph",
    type: "boolean",
    default: "true",
    description: "On DialogContent: animate height to fit the content."
  },
  {
    name: "action",
    type: "(event, details) => unknown",
    description: "On DialogClose: runs first; a Promise keeps the dialog open."
  }
] as const

/**
 * Renders the Dialog page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function DialogPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Form" lead="Submitting saves the project and closes the dialog.">
        <Preview code={formSource}>
          <Form />
        </Preview>
        <Note>
          To validate fields, such as an email address, follow the{" "}
          <TextLink section="components" slug="form">Form</TextLink> page.
        </Note>
      </Section>

      <Section title="Steps">
        <Preview code={stepsSource}>
          <Steps />
        </Preview>
      </Section>

      <Section title="Async close">
        <Preview code={asyncCloseSource}>
          <AsyncClose />
        </Preview>
      </Section>

      <Section
        title="Long content"
        lead="Only the body scrolls."
      >
        <Preview code={longContentSource}>
          <LongContent />
        </Preview>
      </Section>

      <Section
        title="Sheet"
        lead="What small touch screens get by default."
      >
        <Preview code={asSheetSource}>
          <AsSheet />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
