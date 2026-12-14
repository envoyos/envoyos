import { Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Spacing and sizing",
  group: "Basics",
  order: 4,
  lead: "A 4px grid, and a few fixed sizes that everything lines up to: 48px controls, 56px rows, 24px tray padding."
}

const STEPS = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96] as const
const WIDTHS = [
  "w-1",
  "w-2",
  "w-3",
  "w-4",
  "w-5",
  "w-6",
  "w-8",
  "w-10",
  "w-12",
  "w-16",
  "w-24"
] as const

const SIZES = [
  { name: "Control", value: "48px", use: "Fields and primary buttons in trays" },
  { name: "Row", value: "56px", use: "Grouped list rows" },
  { name: "Menu item", value: "32px", use: "Dropdown and context menu items, 44px on touch screens" },
  { name: "Icon button", value: "32px", use: "Close, back, copy" },
  { name: "Tray", value: "400px", use: "Dialog width; 24px side padding" },
  { name: "Content", value: "472px", use: "App column" },
  { name: "Sidebar", value: "260–272px", use: "Docs and settings navigation" }
] as const

export default function SpacingPage() {
  return (
    <>
      <Section title="Scale">
        <div className="flex flex-col gap-2 rounded-2xl bg-bg p-6 shadow-hairline">
          {STEPS.map((step, index) => (
            <div key={step} className="flex items-center gap-4">
              <span className="w-10 font-mono text-[12px] text-fg-subtle">{step}</span>
              <span className={`h-3 rounded-full bg-accent ${WIDTHS[index] ?? ""}`} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Fixed sizes">
        <div className="overflow-hidden rounded-xl shadow-hairline">
          {SIZES.map((size) => (
            <div
              key={size.name}
              className="flex h-14 items-center gap-4 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
            >
              <span className="w-28 font-medium">{size.name}</span>
              <span className="w-24 font-mono text-[13px] text-accent-700">{size.value}</span>
              <span className="text-[15px] text-fg-muted">{size.use}</span>
            </div>
          ))}
        </div>
      </Section>
    </>
  )
}
