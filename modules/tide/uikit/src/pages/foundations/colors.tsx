import { Swatch, type Token } from "../../docs/foundations-swatch.tsx"
import { Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Colors",
  group: "Basics",
  order: 1,
  lead:
    "Neutral greys and one blue accent. Every token has a light and a dark value. Press a swatch to copy its variable."
}

const t = (name: string, variable: string, light: string, dark: string = light): Token => ({
  name,
  variable,
  light,
  dark
})

const TEXT = [
  t("Ink", "--color-ink", "#0f1419", "#eff3f4"),
  t("On ink", "--color-on-ink", "#ffffff", "#0f1419"),
  t("Foreground", "--color-fg", "#0f1419", "#e7e9ea"),
  t("Muted", "--color-fg-muted", "#536471", "#888d92"),
  t("Subtle", "--color-fg-subtle", "#5b6b78", "#858a8f"),
  t("Faint", "--color-fg-faint", "#b9c3c9", "#3e4144"),
  t("Icon", "--color-icon", "#536471", "#858a8f"),
  t("Icon strong", "--color-icon-strong", "#0f1419", "#e7e9ea")
]

const SURFACES = [
  t("Background", "--color-bg", "#ffffff", "#000000"),
  t("Surface 2", "--color-bg-2", "#f7f9f9", "#16181c"),
  t("Surface 3", "--color-bg-3", "#eff3f4", "#1d1f23"),
  t("Surface 3 hover", "--color-bg-3-hover", "#e6eaec", "#272a2f"),
  t("Field", "--color-field", "#eff3f4", "#141619"),
  t("Field 2", "--color-field-2", "#e1e8ed", "#2f3336"),
  t("Popover", "--color-popover", "#ffffff", "#000000"),
  t("Tooltip", "--color-tooltip", "#eff3f4", "#2f3336"),
  t("Overlay", "--color-overlay", "#0f1419", "#16181c"),
  t("Scrim", "--color-scrim", "rgb(0 0 0/.5)", "rgb(0 0 0/.56)")
]

const LINES = [
  t("Hairline", "--color-hairline", "#eff3f4", "#2f3336"),
  t("Border", "--color-border", "#eff3f4", "#2f3336"),
  t("Border strong", "--color-border-strong", "#cfd9de", "#3e4144"),
  t("Hover", "--color-hover", "rgb(15 20 25/.05)", "rgb(231 233 234/.07)"),
  t("Pressed", "--color-pressed", "rgb(15 20 25/.1)", "rgb(231 233 234/.12)")
]

const SOFT = [
  t("Beige", "--color-beige", "#f7f9f9", "#16181c"),
  t("Pill", "--color-pill", "#eff3f4", "#1d1f23"),
  t("Outline", "--color-outline", "#8b98a5", "#536471")
]

const ACCENT = [
  t("50", "--color-accent-50", "#f4fafe", "#031018"),
  t("100", "--color-accent-100", "#e8f5fd", "#041724"),
  t("200", "--color-accent-200", "#c7e6fb", "#07273c"),
  t("300", "--color-accent-300", "#8ecdf7", "#0d466c"),
  t("400", "--color-accent-400", "#4fb3f3", "#1679bb"),
  t("Blue", "--color-accent", "#1d9bf0", "#1d9bf0"),
  t("600", "--color-accent-600", "#1a8cd8", "#4cb0f3"),
  t("700", "--color-accent-700", "#0f6fb3", "#79c3f5"),
  t("800", "--color-accent-800", "#0b4f80", "#c4e5fb"),
  t("Solid", "--color-accent-solid", "#0f76c4", "#0f76c4")
]

const STATUS = [
  t("Valid", "--color-valid", "#34c759", "#32d15f"),
  t("Valid text", "--color-valid-fg", "#166a2e", "#c2e4c3"),
  t("Valid tint", "--color-valid-tint", "rgb(52 199 89/.14)", "rgb(50 209 95/.15)"),
  t("Valid solid", "--color-valid-solid", "#1a8f3f", "#1a8f3f"),
  t("Warning", "--color-warning", "#ff8e00", "#ff9f0a"),
  t("Warning text", "--color-warning-fg", "#8a4d00", "#ffdca8"),
  t("Warning tint", "--color-warning-tint", "rgb(255 142 0/.14)", "rgb(255 159 10/.15)"),
  t("Warning solid", "--color-warning-solid", "#b86200", "#b86200"),
  t("Danger", "--color-danger", "#dc2f26", "#ff453a"),
  t("Danger text", "--color-danger-fg", "#b32922", "#fbb4af"),
  t("Danger tint", "--color-danger-tint", "#ffebea", "rgb(255 69 58/.15)"),
  t("Danger solid", "--color-danger-solid", "#dc2f26", "#d63a30"),
  t("Info", "--color-info", "#0b6fd6", "#409cff"),
  t("Info text", "--color-info-fg", "#0b5db3", "#a9e2fb"),
  t("Info tint", "--color-info-tint", "#e8f4ff", "rgb(64 156 255/.15)"),
  t("Info solid", "--color-info-solid", "#0b6fd6", "#1f78dd")
]

const GRAPHIC = [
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
      <Section title="Surfaces" lead="Flat, with hairlines instead of shadows.">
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
