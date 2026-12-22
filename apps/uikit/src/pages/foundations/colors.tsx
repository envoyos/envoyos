/**
 * The Colors page of the UI kit catalog. Indigo and neutral surfaces. Select a color to copy its token.
 * @stability unstable
 * @since 0.0.1
 */
import { colorToken, Swatch, type Token } from "../../docs/foundations-swatch.tsx"
import { Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Colors",
  group: "Basics",
  order: 1,
  lead: "Indigo and neutral surfaces. Select a color to copy its token."
}

const TEXT = [
  colorToken("Ink", "--color-ink"),
  colorToken("On ink", "--color-on-ink"),
  colorToken("Foreground", "--color-fg"),
  colorToken("Muted", "--color-fg-muted"),
  colorToken("Subtle", "--color-fg-subtle"),
  colorToken("Faint", "--color-fg-faint"),
  colorToken("Icon", "--color-icon"),
  colorToken("Icon strong", "--color-icon-strong"),
  colorToken("Icon muted", "--color-icon-muted"),
  colorToken("Text secondary", "--color-text-secondary"),
  colorToken("Text primary", "--color-text-primary")
]

const SURFACES = [
  colorToken("Action", "--color-action"),
  colorToken("Switch", "--color-switch"),
  colorToken("Panel", "--color-panel"),
  colorToken("Selected", "--color-selected"),
  colorToken("Control border", "--color-control-border"),
  colorToken("Control hover", "--color-control-hover"),
  colorToken("Control active", "--color-control-active"),
  colorToken("Focus", "--color-focus"),

  colorToken("Sidebar", "--color-sidebar"),
  colorToken("Background", "--color-bg"),
  colorToken("Surface 2", "--color-bg-2"),
  colorToken("Surface 3", "--color-bg-3"),
  colorToken("Surface 3 hover", "--color-bg-3-hover"),
  colorToken("Field", "--color-field"),
  colorToken("Field 2", "--color-field-2"),
  colorToken("Popover", "--color-popover"),
  colorToken("Tooltip", "--color-tooltip"),
  colorToken("Overlay", "--color-overlay"),
  colorToken("Scrim", "--color-scrim")
]

const LINES = [
  colorToken("Hairline", "--color-hairline"),
  colorToken("Border", "--color-border"),
  colorToken("Border strong", "--color-border-strong"),
  colorToken("Hover", "--color-hover"),
  colorToken("Pressed", "--color-pressed")
]

const SOFT = [
  colorToken("Flat surface", "--color-surface-flat"),
  colorToken("Pill", "--color-pill"),
  colorToken("Outline", "--color-outline")
]

const ACCENT = [
  colorToken("50", "--color-accent-50"),
  colorToken("100", "--color-accent-100"),
  colorToken("200", "--color-accent-200"),
  colorToken("300", "--color-accent-300"),
  colorToken("400", "--color-accent-400"),
  colorToken("Indigo", "--color-accent"),
  colorToken("600", "--color-accent-600"),
  colorToken("700", "--color-accent-700"),
  colorToken("800", "--color-accent-800"),
  colorToken("Solid", "--color-accent-solid")
]

const STATUS = [
  colorToken("Valid", "--color-valid"),
  colorToken("Valid text", "--color-valid-fg"),
  colorToken("Valid tint", "--color-valid-tint"),
  colorToken("Valid solid", "--color-valid-solid"),
  colorToken("Warning", "--color-warning"),
  colorToken("Warning text", "--color-warning-fg"),
  colorToken("Warning tint", "--color-warning-tint"),
  colorToken("Warning solid", "--color-warning-solid"),
  colorToken("Danger", "--color-danger"),
  colorToken("Danger text", "--color-danger-fg"),
  colorToken("Danger tint", "--color-danger-tint"),
  colorToken("Danger solid", "--color-danger-solid"),
  colorToken("Info", "--color-info"),
  colorToken("Info text", "--color-info-fg"),
  colorToken("Info tint", "--color-info-tint"),
  colorToken("Info solid", "--color-info-solid")
]

const GRAPHIC = [
  colorToken("Series 1", "--color-chart-1"),
  colorToken("Series 2", "--color-chart-2"),
  colorToken("Series 3", "--color-chart-3"),
  colorToken("Sky", "--color-sky"),
  colorToken("Leaf", "--color-leaf"),
  colorToken("Sun", "--color-sun"),
  colorToken("Ember", "--color-ember")
]

function Grid({ tokens }: { readonly tokens: ReadonlyArray<Token> }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {tokens.map((token) => <Swatch key={token.variable} token={token} />)}
    </div>
  )
}

/**
 * Renders the Colors page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ColorsPage() {
  return (
    <>
      <Section title="Text and icons" lead="Faint is for decoration and disabled text only.">
        <Grid tokens={TEXT} />
      </Section>
      <Section title="Surfaces" lead="From the sidebar to floating menus.">
        <Grid tokens={SURFACES} />
      </Section>
      <Section
        title="Lines and state layers"
        lead="State layers are the text color at low alpha, so they work on any surface."
      >
        <Grid tokens={LINES} />
      </Section>
      <Section title="Control surfaces" lead="Compare resting, hovered and pressed controls in the current theme.">
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["Page", "bg-bg"],
            ["Card", "panel-surface bg-panel"],
            ["Menu", "popup-surface bg-popover"]
          ].map(([label, surface]) => (
            <div key={label} className={"rounded-xl p-4 " + surface}>
              <h3 className="mb-3 text-[13px] font-medium">{label}</h3>
              <div className="grid grid-cols-3 gap-2 text-xs text-fg-muted">
                {[
                  ["Rest", "bg-[var(--control-rest,var(--color-action))]"],
                  ["Hover", "bg-[var(--control-over,var(--color-control-hover))]"],
                  ["Pressed", "bg-[var(--control-down,var(--color-selected))]"]
                ].map(([name, background]) => (
                  <div key={name}>
                    <div
                      className={"mb-2 h-10 rounded-lg shadow-[0_0_0_.5px_var(--control-edge,var(--color-border))] "
                        + background}
                    />
                    {name}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Soft fills" lead="Quiet cards, pills and outlines.">
        <Grid tokens={SOFT} />
      </Section>
      <Section title="Accent" lead="Accent text uses 700 in light. White text sits on Solid.">
        <Grid tokens={ACCENT} />
      </Section>
      <Section title="Status" lead="A fill, a text color and a tint for each.">
        <Grid tokens={STATUS} />
      </Section>
      <Section title="Graphic" lead="Avatars and charts. Not for text.">
        <Grid tokens={GRAPHIC} />
      </Section>
    </>
  )
}
