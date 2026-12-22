/**
 * The Breadcrumb page of the UI kit catalog. Shows where you are in a tree of pages.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Collapsed, { source as collapsedSource } from "../../examples/breadcrumb/Collapsed.tsx?example"
import CustomSeparator, { source as customSeparatorSource } from "../../examples/breadcrumb/CustomSeparator.tsx?example"
import FileBrowser, { source as fileBrowserSource } from "../../examples/breadcrumb/FileBrowser.tsx?example"
import LongNames, { source as longNamesSource } from "../../examples/breadcrumb/LongNames.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Breadcrumb",
  group: "Navigation",
  order: 4,
  lead: "Shows where you are in a tree of pages."
}

const PROPS = [
  {
    name: "Breadcrumb",
    type: "nav",
    description: "Named “Breadcrumb” unless you pass aria-label."
  },
  { name: "BreadcrumbLink", type: "a", description: "A level you can go back to." },
  { name: "BreadcrumbPage", type: "span", description: "The current level, with aria-current." },
  { name: "BreadcrumbSeparator", type: "li", description: "A chevron, or your own children." },
  { name: "BreadcrumbEllipsis", type: "span", description: "Stands in for collapsed levels." }
] as const

/**
 * Renders the Breadcrumb page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function BreadcrumbPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={fileBrowserSource}>
          <FileBrowser />
        </Preview>
      </Section>

      <Section title="Collapsed">
        <Preview height="sm" code={collapsedSource}>
          <Collapsed />
        </Preview>
      </Section>

      <Section title="Custom separator">
        <Preview height="sm" code={customSeparatorSource}>
          <CustomSeparator />
        </Preview>
      </Section>

      <Section title="Long names">
        <Preview height="sm" code={longNamesSource}>
          <LongNames />
        </Preview>
      </Section>

      <Section title="Parts">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
