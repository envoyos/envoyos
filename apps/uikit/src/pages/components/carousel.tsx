/**
 * The Carousel page of the UI kit catalog. Slides you swipe or page through.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Autoplay, { source as autoplaySource } from "../../examples/carousel/Autoplay.tsx?example"
import SeveralPerPage, { source as severalPerPageSource } from "../../examples/carousel/SeveralPerPage.tsx?example"
import Workspaces, { source as workspacesSource } from "../../examples/carousel/Workspaces.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Carousel",
  group: "Display",
  order: 9,
  lead: "Slides you swipe or page through.",
  uses: ["@ui-sdk/react/carousel"]
}

const PROPS = [
  { name: "page / defaultPage", type: "number", description: "Carousel: current page, from 1." },
  {
    name: "slidesPerPage",
    type: "number | \"auto\"",
    description: "Carousel: how many slides one page holds."
  },
  { name: "loop", type: "boolean", description: "Carousel: wrap from last to first." },
  {
    name: "defaultPlaying / interval",
    type: "boolean / number",
    description: "Carousel: rotate on its own; pauses on hover."
  },
  { name: "count", type: "number", description: "CarouselDots: how many pages to draw." },
  {
    name: "CarouselControls",
    type: "ReactNode",
    description: "The row under the slides: arrows and dots."
  }
] as const

/**
 * Renders the Carousel page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CarouselPage() {
  return (
    <>
      <Section title="Workspaces">
        <Preview height="xl" code={workspacesSource}>
          <Workspaces />
        </Preview>
      </Section>

      <Section title="Several per page">
        <Preview height="lg" code={severalPerPageSource}>
          <SeveralPerPage />
        </Preview>
      </Section>

      <Section title="Autoplay" lead="Rotates on its own and pauses on hover.">
        <Preview height="lg" code={autoplaySource}>
          <Autoplay />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
