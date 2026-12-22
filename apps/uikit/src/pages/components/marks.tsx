/**
 * The App and provider icons page of the UI kit catalog. Local artwork for apps, accounts and connected services.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import Applications, { source as applicationsSource } from "../../examples/marks/Applications.tsx?example"
import Providers, { source as providersSource } from "../../examples/marks/Providers.tsx?example"
import ViewControls, { source as viewControlsSource } from "../../examples/marks/ViewControls.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "App and provider icons",
  group: "Display",
  order: 11,
  lead: "Local artwork for apps, accounts and connected services."
}

/**
 * Renders the App and provider icons page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
