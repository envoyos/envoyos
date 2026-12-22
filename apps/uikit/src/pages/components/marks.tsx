import { Preview, Section } from "../../docs/kit.tsx"
import Applications, { source as applicationsSource } from "../../examples/marks/Applications.tsx?example"
import Providers, { source as providersSource } from "../../examples/marks/Providers.tsx?example"
import ViewControls, { source as viewControlsSource } from "../../examples/marks/ViewControls.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "App and provider icons",
  group: "Display",
  order: 11,
  lead: "Local artwork for apps, accounts and connected services."
}

export default function MarksPage() {
  return (
    <>
      <Section title="Applications">
        <Preview code={applicationsSource}>
          <Applications />
        </Preview>
      </Section>

      <Section title="Providers">
        <Preview code={providersSource}>
          <Providers />
        </Preview>
      </Section>

      <Section title="View controls">
        <Preview code={viewControlsSource}>
          <ViewControls />
        </Preview>
      </Section>
    </>
  )
}
