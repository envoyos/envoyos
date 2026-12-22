/**
 * The Avatar page of the UI kit catalog. A person's image, with an initial as fallback.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ColorAndShape, { source as colorAndShapeSource } from "../../examples/avatar/ColorAndShape.tsx?example"
import FallbackColors, { source as fallbackColorsSource } from "../../examples/avatar/FallbackColors.tsx?example"
import Group, { source as groupSource } from "../../examples/avatar/Group.tsx?example"
import Image, { source as imageSource } from "../../examples/avatar/Image.tsx?example"
import OnACard, { source as onACardSource } from "../../examples/avatar/OnACard.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/avatar/Sizes.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Avatar",
  group: "Display",
  order: 4,
  lead: "A person's image, with an initial as fallback.",
  uses: ["@ui-sdk/react/avatar"]
}

const PROPS = [
  {
    name: "name",
    type: "string",
    description: "Seeds the fallback; also the accessible name."
  },
  { name: "src", type: "string", description: "Image URL. Fades in when loaded." },
  { name: "color", type: "string", description: "Overrides the derived color." },
  {
    name: "size",
    type: "\"xs\" | \"sm\" | \"md\" | \"lg\" | \"xl\"",
    default: "\"md\"",
    description: "20, 28, 36, 48 or 64px."
  },
  {
    name: "shape",
    type: "\"circle\" | \"square\"",
    default: "\"circle\"",
    description: "Square uses a 30% radius, for collections."
  },
  {
    name: "max",
    type: "number",
    default: "4",
    description: "AvatarGroup: how many before a +N chip."
  }
] as const

/**
 * Renders the Avatar page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AvatarPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="Fallback colors">
        <Preview code={fallbackColorsSource}>
          <FallbackColors />
        </Preview>
      </Section>

      <Section title="Color and shape">
        <Preview code={colorAndShapeSource}>
          <ColorAndShape />
        </Preview>
      </Section>

      <Section title="Image">
        <Preview code={imageSource}>
          <Image />
        </Preview>
      </Section>

      <Section title="Group">
        <Preview code={groupSource}>
          <Group />
        </Preview>
      </Section>

      <Section title="On a card" lead="Join to see yourself added to the group.">
        <Preview code={onACardSource}>
          <OnACard />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
