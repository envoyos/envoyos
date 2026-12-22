/**
 * The Radius and depth page of the UI kit catalog. Corners grow with the size of the thing. Depth comes from a
 * hairline plus a long, faint blur, never a hard drop shadow.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import FocusRing, { source as focusRingSource } from "../../examples/radius/FocusRing.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Radius and depth",
  group: "Basics",
  order: 3,
  lead:
    "Corners grow with the size of the thing. Depth comes from a hairline plus a long, faint blur, never a hard drop shadow."
}

const RADII = [
  { token: "rounded-xs", px: "4", use: "Checkbox, kbd" },
  { token: "rounded-sm", px: "6", use: "Small fields, tooltips, close buttons" },
  { token: "rounded-md", px: "8", use: "Fields, menu items, square buttons" },
  { token: "rounded-lg", px: "10", use: "Large fields, segmented controls" },
  { token: "rounded-xl", px: "12", use: "Cards, menus, popovers, drawers" },
  { token: "rounded-2xl", px: "16", use: "Page panels. Dialogs use 21px" },
  { token: "rounded-3xl", px: "20", use: "Hero cards, marketing stages" },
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

/**
 * Renders the Radius and depth page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
        lead="A 2px gap in the surface color, then a 1px accent ring. Shown only for keyboard focus. Press Tab to try it."
      >
        <div className="flex flex-wrap gap-4 rounded-2xl bg-bg p-8 shadow-hairline">
          <span className="inline-flex h-12 items-center rounded-lg bg-ink px-5 font-[550] text-on-ink shadow-focus">
            Save changes
          </span>
          <span className="inline-flex h-12 w-64 items-center rounded-md bg-bg px-4 text-fg shadow-focus">
            ana@example.com
          </span>
        </div>
        <Preview height="sm" code={focusRingSource}>
          <FocusRing />
        </Preview>
      </Section>
    </>
  )
}
