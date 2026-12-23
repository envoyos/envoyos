/**
 * The Typography page of the UI kit catalog. Inter for interface text and headings, bundled with the kit. JetBrains
 * Mono for code and identifiers where installed, otherwise the system monospace.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import Numbers, { source as numbersSource } from "../../examples/type-scale/Numbers.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Typography",
  group: "Basics",
  order: 2,
  lead:
    "Inter for interface text and headings, bundled with the kit. JetBrains Mono for code and identifiers where installed, otherwise the system monospace.",
  uses: ["Inter", "JetBrains Mono"]
}

const SCALE = [
  {
    name: "Display",
    spec: "Inter 500, 72/78, −1.6",
    className: "font-display text-[72px] leading-[78px] font-medium tracking-[-0.022em] text-fg",
    sample: "Make it feel right."
  },
  {
    name: "Headline",
    spec: "Inter 590, 44/44, −0.44",
    className: "font-display text-[44px] leading-[44px] font-[590] tracking-[-0.01em] text-fg",
    sample: "Details that matter."
  },
  {
    name: "Section",
    spec: "Inter 600, 22/28, −0.44",
    className: "text-[22px] leading-7 font-semibold tracking-[-0.02em]",
    sample: "Overview"
  },
  {
    name: "Title",
    spec: "Inter 600, 18/22, −0.26",
    className: "text-lg leading-[22px] font-semibold tracking-[-0.016em]",
    sample: "Edit profile"
  },
  {
    name: "Row",
    spec: "Inter 500, 13/20",
    className: "text-[13px] leading-5 font-medium",
    sample: "Ana Silva"
  },
  {
    name: "Button",
    spec: "Inter 500, 12/16",
    className: "text-xs font-medium",
    sample: "Save changes"
  },
  {
    name: "Body",
    spec: "Inter 400, 16/24",
    className: "text-base leading-6",
    sample: "Good interfaces get out of the way, so people can do what they came to do."
  },
  {
    name: "Caption",
    spec: "Inter 400, 14/20, muted",
    className: "text-sm leading-5 text-fg-muted",
    sample: "Updated 12 minutes ago"
  },
  {
    name: "Eyebrow",
    spec: "Inter 600, 14/20",
    className: "text-sm leading-5 font-semibold text-info",
    sample: "New"
  },
  {
    name: "Mono",
    spec: "JetBrains Mono 400, 13/20",
    className: "font-mono text-[13px] leading-5",
    sample: "0xd8dA…6045"
  }
] as const

/**
 * Renders the Typography page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TypographyPage() {
  return (
    <>
      <Section title="Scale">
        <div className="flex flex-col divide-y divide-hairline rounded-2xl shadow-hairline">
          {SCALE.map((row) => (
            <div
              key={row.name}
              className="flex flex-col gap-2 px-6 py-6 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8"
            >
              <p className={`${row.className} min-w-0 text-balance`}>{row.sample}</p>
              <div className="flex shrink-0 flex-col sm:items-end">
                <span className="text-[13px] font-semibold text-fg">{row.name}</span>
                <span className="font-mono text-[11px] text-fg-subtle">{row.spec}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Numbers" lead="Tabular figures, so digits keep their width as the value changes.">
        <Preview code={numbersSource}>
          <Numbers />
        </Preview>
      </Section>
    </>
  )
}
