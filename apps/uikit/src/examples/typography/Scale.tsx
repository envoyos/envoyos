/**
 * Typography example: the type scale, from the page title to muted text.
 * @stability unstable
 * @since 0.0.1
 */
import {
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLarge,
  TypographyLead,
  TypographyLink,
  TypographyMuted,
  TypographyP,
  TypographySmall
} from "@envoyos/ui/typography"

/**
 * The type scale, from the page title to muted text.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Scale() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <TypographyH1>Build interfaces without guessing</TypographyH1>
      <TypographyH2>What shipped this week</TypographyH2>
      <TypographyH3>Changes that moved the numbers</TypographyH3>
      <TypographyH4>Core team</TypographyH4>
      <TypographyLead>
        A calm set of components for the apps you build, with defaults that already look finished.
      </TypographyLead>
      <TypographyP>
        Every component reads its colors from tokens such as{" "}
        <TypographyInlineCode>--color-fg-muted</TypographyInlineCode>, so a theme change reaches all of them. Read the
        {" "}
        <TypographyLink href="https://example.com/docs/theming" target="_blank" rel="noreferrer">
          theming notes
        </TypographyLink>{" "}
        to see how.
      </TypographyP>
      <TypographyLarge>12 projects ready</TypographyLarge>
      <TypographySmall>Updated 4 minutes ago</TypographySmall>
      <TypographyMuted>Nothing is shared until you invite someone.</TypographyMuted>
    </div>
  )
}
