import { Swatch, type Token } from "../../docs/foundations-swatch.tsx"
import { Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Colors",
  group: "Basics",
  order: 1,
  lead: "Indigo and neutral surfaces. Select a color to copy its token."
}

const t = (name: string, variable: string, light: string, dark: string = light): Token => ({
  name,
  variable,
  light,
  dark
})

const TEXT = [
  t("Ink", "--color-ink", "#191a1d", "#f7f8f8"),
  t("On ink", "--color-on-ink", "#ffffff", "#08090a"),
  t("Foreground", "--color-fg", "#232427", "#e6e7e9"),
  t("Muted", "--color-fg-muted", "#525458", "#b2b5ba"),
  t("Subtle", "--color-fg-subtle", "#66696f", "#96999f"),
  t("Faint", "--color-fg-faint", "#a3a5aa", "#62666d"),
  t("Icon", "--color-icon", "#65676d", "#96999f"),
  t("Icon strong", "--color-icon-strong", "#28292c", "#d0d6e0")
]

const SURFACES = [
  t("Panel", "--color-panel", "#fcfcfc", "#121314"),
  t("Selected", "--color-selected", "#ebebee", "#1e2023"),
  t("Control border", "--color-control-border", "#dcdde0", "#34343a"),
  t("Control hover", "--color-control-hover", "#f4f4f5", "#292a2e"),
  t("Control active", "--color-control-active", "#ebebed", "#202125"),
  t("Text secondary", "--color-text-secondary", "#45474b", "#d0d6e0"),
  t("Text primary", "--color-text-primary", "#141517", "#f7f8f8"),
  t("Icon muted", "--color-icon-muted", "#73767b", "#8a8f98"),
  t("Focus", "--color-focus", "#505dc1", "#919aff"),

  t("Sidebar", "--color-sidebar", "#f6f6f7", "#08090a"),
  t("Background", "--color-bg", "#ffffff", "#0f1011"),
  t("Surface 2", "--color-bg-2", "#fafafa", "#141516"),
  t("Surface 3", "--color-bg-3", "#efeff0", "#232326"),
  t("Surface 3 hover", "--color-bg-3-hover", "#e8e8ea", "#2c2d30"),
  t("Field", "--color-field", "#f3f3f4", "#191a1b"),
  t("Field 2", "--color-field-2", "#e8e8ea", "#28282c"),
  t("Popover", "--color-popover", "#ffffff", "#1c1c1f"),
  t("Tooltip", "--color-tooltip", "#f0f0f2", "#28282c"),
  t("Overlay", "--color-overlay", "#191a1f", "#141416"),
  t("Scrim", "--color-scrim", "rgb(0 0 0 / 0.2)", "rgb(0 0 0 / 0.56)")
]

const LINES = [
  t("Hairline", "--color-hairline", "#e8e8ea", "#23252a"),
  t("Border", "--color-border", "#dcdde0", "#303135"),
  t("Border strong", "--color-border-strong", "#bdbfc4", "#44464a"),
  t("Hover", "--color-hover", "rgb(0 0 0 / 0.05)", "rgb(255 255 255 / 0.06)"),
  t("Pressed", "--color-pressed", "rgb(0 0 0 / 0.1)", "rgb(255 255 255 / 0.1)")
]

const SOFT = [
  t("Beige", "--color-beige", "#f8f8fa", "#18191d"),
  t("Pill", "--color-pill", "#f1f1f2", "#1c1d20"),
  t("Outline", "--color-outline", "#777a87", "#737684")
]

const ACCENT = [
  t("50", "--color-accent-50", "#f5f5ff", "#191b2b"),
  t("100", "--color-accent-100", "#ecedff", "#212137"),
  t("200", "--color-accent-200", "#daddff", "#30345c"),
  t("300", "--color-accent-300", "#bcc1ff", "#434b93"),
  t("400", "--color-accent-400", "#9098f9", "#6972da"),
  t("Indigo", "--color-accent", "#535bc9", "#9ba4ff"),
  t("600", "--color-accent-600", "#4e55be", "#b1b8ff"),
  t("700", "--color-accent-700", "#4349a5", "#c6cbff"),
  t("800", "--color-accent-800", "#32377c", "#dee0ff"),
  t("Solid", "--color-accent-solid", "#555ec9", "#5962ce")
]

const STATUS = [
  t("Valid", "--color-valid", "#34c759", "#32d15f"),
  t("Valid text", "--color-valid-fg", "#166a2e", "#c2e4c3"),
  t("Valid tint", "--color-valid-tint", "rgb(52 199 89 / 0.14)", "rgb(50 209 95 / 0.15)"),
  t("Valid solid", "--color-valid-solid", "#1a8f3f"),
  t("Warning", "--color-warning", "#ff8e00", "#ff9f0a"),
  t("Warning text", "--color-warning-fg", "#8a4d00", "#ffdca8"),
  t("Warning tint", "--color-warning-tint", "rgb(255 142 0 / 0.14)", "rgb(255 159 10 / 0.15)"),
  t("Warning solid", "--color-warning-solid", "#b86200"),
  t("Danger", "--color-danger", "#dc2f26", "#ff453a"),
  t("Danger text", "--color-danger-fg", "#b32922", "#fbb4af"),
  t("Danger tint", "--color-danger-tint", "#ffebea", "rgb(255 69 58 / 0.15)"),
  t("Danger solid", "--color-danger-solid", "#dc2f26", "#d63a30"),
  t("Info", "--color-info", "#0b6fd6", "#409cff"),
  t("Info text", "--color-info-fg", "#0b5db3", "#a9e2fb"),
  t("Info tint", "--color-info-tint", "#e8f4ff", "rgb(64 156 255 / 0.15)"),
  t("Info solid", "--color-info-solid", "#0b6fd6", "#1f78dd")
]

const GRAPHIC = [
  t("Series 1", "--color-chart-1", "#636cde", "#9099ff"),
  t("Series 2", "--color-chart-2", "#eb6834", "#d95926"),
  t("Series 3", "--color-chart-3", "#29998a", "#56c4b2"),
  t("Sky", "--color-sky", "#4dafff"),
  t("Leaf", "--color-leaf", "#44c67f"),
  t("Sun", "--color-sun", "#f5b442"),
  t("Ember", "--color-ember", "#ff5310")
]

function Grid({ tokens }: { readonly tokens: ReadonlyArray<Token> }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {tokens.map((token) => <Swatch key={token.variable} token={token} />)}
    </div>
  )
}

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
        lead="State layers are the text colour at low alpha, so they work on any surface."
      >
        <Grid tokens={LINES} />
      </Section>
      <Section title="Soft fills" lead="Quiet cards, pills and outlines.">
        <Grid tokens={SOFT} />
      </Section>
      <Section title="Accent" lead="Accent text uses 700 in light. White text sits on Solid.">
        <Grid tokens={ACCENT} />
      </Section>
      <Section title="Status" lead="A fill, a text colour and a tint for each.">
        <Grid tokens={STATUS} />
      </Section>
      <Section title="Graphic" lead="Avatars and charts. Not for text.">
        <Grid tokens={GRAPHIC} />
      </Section>
    </>
  )
}
