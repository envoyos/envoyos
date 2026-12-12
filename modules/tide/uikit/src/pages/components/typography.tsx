import {
  Prose,
  TypographyBlockquote,
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLarge,
  TypographyLead,
  TypographyLink,
  TypographyList,
  TypographyMuted,
  TypographyOrderedList,
  TypographyP,
  TypographySmall
} from "@envoyos/tide-ui/typography"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Typography",
  group: "Display",
  order: 1,
  lead: "Headings, body text and prose styles.",
  uses: []
}

const COLUMNS = ["Style", "Size / leading", "Weight", "Notes"] as const

const ROWS = [
  { name: "h1", type: "36/42, 44/50 from sm", default: "600", description: "Inter Tight, −3.2% tracking, balanced." },
  { name: "h2", type: "28/34", default: "600", description: "Inter Tight, −2.6%." },
  { name: "h3", type: "22/28", default: "600", description: "Inter Tight, −2%." },
  { name: "h4", type: "17/24", default: "600", description: "Inter, −1.4%." },
  { name: "lead", type: "19/29", default: "400", description: "Muted, for the line under a title." },
  { name: "p", type: "16/26", default: "400", description: "Body text; wraps without orphans." },
  { name: "large", type: "17/24", default: "600", description: "A short emphasised line." },
  { name: "small", type: "13/18", default: "500", description: "Meta text, like timestamps." },
  { name: "muted", type: "14/20", default: "400", description: "Secondary text in fg-subtle." },
  { name: "code", type: "0.875em", default: "500", description: "Monospace on a tinted field." }
] as const

export default function TypographyPage() {
  return (
    <>
      <Section title="Scale">
        <Preview stage="plain" className="items-stretch justify-start">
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
              <TypographyInlineCode>--color-fg-muted</TypographyInlineCode>, so a theme change reaches all of them. Read
              the <TypographyLink href="#scale">theming notes</TypographyLink> to see how.
            </TypographyP>
            <TypographyLarge>12 projects ready</TypographyLarge>
            <TypographySmall>Updated 4 minutes ago</TypographySmall>
            <TypographyMuted>Nothing is shared until you invite someone.</TypographyMuted>
          </div>
        </Preview>
      </Section>

      <Section title="Quotes and lists">
        <Preview stage="plain" className="items-stretch justify-start">
          <div className="flex w-full min-w-0 flex-col gap-5">
            <TypographyBlockquote>
              “Make it work, make it right, make it fast.”
            </TypographyBlockquote>
            <TypographyList>
              <li>Review changes within the first hour</li>
              <li>Write a summary, not a changelog</li>
              <li>A very long item that wraps onto a second line to check the hanging indent and the line height</li>
            </TypographyList>
            <TypographyOrderedList>
              <li>Create a workspace</li>
              <li>Invite your team</li>
              <li>Ship the first project</li>
            </TypographyOrderedList>
          </div>
        </Preview>
      </Section>

      <Section title="Prose">
        <Preview stage="plain" className="items-stretch justify-start">
          <Prose>
            <h2>Weekly summary</h2>
            <p>
              Documentation did most of the work this week. Pages with a <strong>code sample at the top</strong>{" "}
              got twice the visits, and <code>guides</code> brought in the most signups.{" "}
              <a href="#prose">See every page</a>.
            </p>
            <h3>Top pages</h3>
            <div>
              <table>
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Views</th>
                    <th>Signups</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Getting started in five minutes</td>
                    <td>48,210</td>
                    <td>312</td>
                  </tr>
                  <tr>
                    <td>What we learned from 1,000 installs</td>
                    <td>21,904</td>
                    <td>88</td>
                  </tr>
                  <tr>
                    <td>Release notes</td>
                    <td>3,117</td>
                    <td>9</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <blockquote>Keep the docs close to the code. It's still the best lever you have.</blockquote>
            <ul>
              <li>Release between 08:00 and 10:00</li>
              <li>
                Ask the core team first
                <ul>
                  <li>Then contributors</li>
                </ul>
              </li>
            </ul>
            <hr />
            <p>Next summary on Monday.</p>
          </Prose>
        </Preview>
      </Section>

      <Section title="Styles">
        <PropsTable rows={ROWS} columns={COLUMNS} />
      </Section>
    </>
  )
}
