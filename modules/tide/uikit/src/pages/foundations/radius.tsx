import { CodeBlock, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Radius and depth",
  group: "Basics",
  order: 3,
  lead:
    "Corners grow with the size of the thing. Depth comes from a hairline plus a long, faint blur, never a hard drop shadow."
}

const RADII = [
  { token: "rounded-xs", px: "6", use: "Checkbox, kbd" },
  { token: "rounded-sm", px: "8", use: "Menu items, 28px buttons" },
  { token: "rounded-md", px: "12", use: "Fields, 40px buttons, nav items" },
  { token: "rounded-lg", px: "14", use: "Cards, 48px buttons, menus" },
  { token: "rounded-xl", px: "16", use: "Grouped lists, 52px buttons" },
  { token: "rounded-2xl", px: "20", use: "Trays and dialogs" },
  { token: "rounded-3xl", px: "24", use: "Hero cards, marketing stages" },
  { token: "rounded-full", px: "∞", use: "Pills, avatars, switches" }
] as const

const SHADOWS = [
  {
    token: "shadow-hairline",
    use: "Grouped lists, code, inputs on white",
    className: "shadow-hairline"
  },
  { token: "shadow-card", use: "Name cards and list cards", className: "shadow-card" },
  { token: "shadow-raised", use: "Hovered cards", className: "shadow-raised" },
  { token: "shadow-popover", use: "Popovers, selects, hover cards", className: "shadow-popover" },
  { token: "shadow-overlay", use: "Trays and dialogs", className: "shadow-overlay" },
  { token: "shadow-menu", use: "Menus, selects and toasts", className: "shadow-menu" }
] as const

export default function RadiusPage() {
  return (
    <>
      <Section title="Radius">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RADII.map((radius) => (
            <div key={radius.token} className="flex flex-col gap-3">
              <div className={`h-24 bg-bg-3 ${radius.token}`} />
              <div className="flex flex-col">
                <span className="font-mono text-[12px] text-fg">{radius.token}</span>
                <span className="text-[13px] text-fg-muted">
                  {radius.px}px, {radius.use}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Elevation">
        <div className="grid grid-cols-1 gap-6 rounded-2xl bg-bg p-8 shadow-hairline sm:grid-cols-3">
          {SHADOWS.map((shadow) => (
            <div key={shadow.token} className="flex flex-col gap-3">
              <div className={`h-28 rounded-2xl bg-bg dark:bg-popover ${shadow.className}`} />
              <div className="flex flex-col">
                <span className="font-mono text-[12px] text-fg">{shadow.token}</span>
                <span className="text-[13px] text-fg-muted">{shadow.use}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Focus"
        lead="A 2px gap in the surface colour, then a 2px accent ring. Shown only for keyboard focus."
      >
        <div className="flex flex-wrap gap-4 rounded-2xl bg-bg p-8 shadow-hairline">
          <span className="inline-flex h-12 items-center rounded-lg bg-ink px-5 font-[550] text-on-ink shadow-focus">
            Save changes
          </span>
          <span className="inline-flex h-12 w-64 items-center rounded-md bg-bg px-4 text-fg shadow-focus">
            jane@example.com
          </span>
        </div>
        <CodeBlock code={`<button className="focus-ring">…</button>`} />
      </Section>
    </>
  )
}
