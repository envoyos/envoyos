/**
 * The File input page of the UI kit catalog. The browser's file chooser, for upload buttons, picture labels and drop
 * zones.
 * @stability unstable
 * @since 0.0.1
 */
/**
 * The File input catalog page.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/file-input/Basic.tsx?example"
import PictureLabel, { source as pictureLabelSource } from "../../examples/file-input/PictureLabel.tsx?example"
import UploadButton, { source as uploadButtonSource } from "../../examples/file-input/UploadButton.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * Where the File input page sits in the catalog.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "File input",
  group: "Forms",
  order: 26,
  lead: "The browser's file chooser, for upload buttons, picture labels and drop zones."
}

const PROPS = [
  {
    name: "accept",
    type: "string",
    description: "File types the chooser offers, like image/png or .zip. Check the type again when you read the file."
  },
  { name: "multiple", type: "boolean", default: "false", description: "Allow several files at once." },
  {
    name: "onChange",
    type: "(event) => void",
    description: "Read event.currentTarget.files, then clear value so the same file can be chosen again."
  },
  { name: "ref", type: "Ref<HTMLInputElement>", description: "Call click() on it to open the chooser from a button." },
  { name: "hidden / disabled", type: "boolean", description: "Native input attributes." },
  {
    name: "value / defaultValue",
    type: "never",
    description: "Not accepted. The browser owns the file list; clear it through the element."
  }
] as const

/**
 * The File input page: examples, props and accessibility notes.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
/**
 * Renders the File input page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function FileInputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Opened by a button" lead="Hide the input and open it from a Button when the list is the focus.">
        <Preview height="lg" code={uploadButtonSource}>
          <UploadButton />
        </Preview>
      </Section>

      <Section title="Picture label">
        <Preview code={pictureLabelSource}>
          <PictureLabel />
        </Preview>
      </Section>

      <Section title="Accessibility">
        <Note>
          Name every file input with a Label or aria-label, including a hidden one: the button that opens it carries the
          visible name. Announce the chosen file in a polite live region, and say which types and sizes are accepted
          before someone picks.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
