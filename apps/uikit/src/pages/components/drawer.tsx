import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import BottomSheet, { source as bottomSheetSource } from "../../examples/drawer/BottomSheet.tsx?example"
import FromLeft, { source as fromLeftSource } from "../../examples/drawer/FromLeft.tsx?example"
import FromRight, { source as fromRightSource } from "../../examples/drawer/FromRight.tsx?example"
import FromTop, { source as fromTopSource } from "../../examples/drawer/FromTop.tsx?example"
import SnapPoints, { source as snapPointsSource } from "../../examples/drawer/SnapPoints.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Drawer",
  group: "Overlays",
  order: 3,
  lead: "A sheet that slides in from an edge and rests at snap points.",
  uses: ["@ui-sdk/react/drawer"]
}

const PROPS = [
  {
    name: "side",
    type: "\"bottom\" | \"top\" | \"left\" | \"right\" | \"start\" | \"end\"",
    default: "\"bottom\"",
    description: "The edge it comes from."
  },
  {
    name: "snapPoints",
    type: "SnapPoint[]",
    description: "Where it can rest."
  },
  { name: "defaultSnapPoint", type: "SnapPoint", description: "Where it opens." },
  {
    name: "expandOnScroll",
    type: "boolean",
    default: "false",
    description: "Scrolling grows the sheet first."
  },
  {
    name: "modalAbove",
    type: "SnapPoint",
    description: "At or below it, the page stays usable."
  },
  {
    name: "grip",
    type: "boolean",
    default: "true",
    description: "On DrawerContent: the grab handle."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "false",
    description: "On DrawerContent: a corner close button."
  }
] as const

export default function DrawerPage() {
  return (
    <>
      <Section title="Bottom sheet">
        <Preview code={bottomSheetSource}>
          <BottomSheet />
        </Preview>
      </Section>

      <Section title="Snap points">
        <Preview code={snapPointsSource}>
          <SnapPoints />
        </Preview>
      </Section>

      <Section title="Sides">
        <Preview code={fromLeftSource}>
          <FromLeft />
        </Preview>
        <Preview code={fromRightSource}>
          <FromRight />
        </Preview>
        <Preview code={fromTopSource}>
          <FromTop />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
