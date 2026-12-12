import { type MouseEvent, type ReactNode, useCallback, useState } from "react"

import {
  BookOpenIcon,
  ChartLineIcon,
  DatabaseIcon,
  NewspaperIcon,
  PuzzleIcon,
  UsersIcon,
  ZapIcon
} from "@envoyos/ui/icons"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTopLink,
  NavigationMenuTrigger
} from "@envoyos/ui/navigation-menu"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Navigation menu",
  group: "Navigation",
  order: 2,
  lead: "Site navigation with panels that morph between triggers.",
  uses: ["@ui-sdk/react/navigation-menu"]
}

const PRODUCT = [
  {
    title: "Analytics",
    description: "See how people use your product, in real time.",
    icon: <ChartLineIcon aria-hidden="true" />
  },
  {
    title: "Automations",
    description: "Run a workflow whenever something happens.",
    icon: <ZapIcon aria-hidden="true" />
  },
  {
    title: "Reports",
    description: "Scheduled summaries for the whole team.",
    icon: <NewspaperIcon aria-hidden="true" />
  }
] as const

const RESOURCES = [
  {
    title: "Documentation",
    description: "Guides and references, from setup to scale.",
    icon: <BookOpenIcon aria-hidden="true" />
  },
  {
    title: "Integrations",
    description: "Connect the tools your team already uses.",
    icon: <PuzzleIcon aria-hidden="true" />
  },
  {
    title: "Data export",
    description: "Download everything as CSV or JSON.",
    icon: <DatabaseIcon aria-hidden="true" />
  },
  {
    title: "Community",
    description: "Ask questions and share what you built.",
    icon: <UsersIcon aria-hidden="true" />
  }
] as const

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The open item." },
  {
    name: "sideOffset",
    type: "number",
    default: "8",
    description: "Gap between the list and the viewport."
  },
  {
    name: "title / description / icon",
    type: "ReactNode",
    description: "On NavigationMenuLink: the rich link layout."
  },
  { name: "current", type: "boolean", description: "On a link: marks the current page." },
  {
    name: "NavigationMenuTopLink",
    type: "component",
    description: "A plain link beside the triggers."
  }
] as const

const PAGES: Record<string, string> = {
  ...Object.fromEntries([...PRODUCT, ...RESOURCES].map((link) => [link.title, link.description])),
  Pricing: "Free for 3 seats, then $12 a seat each month.",
  Changelog: "What shipped this week, and what changed."
}

function DemoLink({
  title,
  description,
  icon,
  current,
  onNavigate
}: {
  readonly title: string
  readonly description: string
  readonly icon: ReactNode
  readonly current: boolean
  readonly onNavigate: (title: string) => void
}) {
  // The demo navigates in place; in an app, the href (or your router's link) does.
  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onNavigate(title)
  }, [onNavigate, title])
  return (
    <NavigationMenuLink
      href={`#${title.toLowerCase().replaceAll(" ", "-")}`}
      current={current}
      title={title}
      description={description}
      icon={icon}
      onClick={navigate}
    />
  )
}

function TopLink({ title, current, onNavigate }: {
  readonly title: string
  readonly current: boolean
  readonly onNavigate: (title: string) => void
}) {
  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onNavigate(title)
  }, [onNavigate, title])
  return (
    <NavigationMenuTopLink href={`#${title.toLowerCase()}`} current={current} onClick={navigate}>
      {title}
    </NavigationMenuTopLink>
  )
}

function SiteNavigation() {
  const [page, setPage] = useState("Analytics")
  return (
    <div className="flex w-full flex-col items-center gap-6">
      <NavigationMenu aria-label="Main">
        <NavigationMenuList>
          <NavigationMenuItem value="product">
            <NavigationMenuTrigger>Product</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="m-0 flex w-[min(18rem,calc(100vw-3rem))] list-none flex-col gap-0.5 p-0">
                {PRODUCT.map((link) => (
                  <li key={link.title}>
                    <DemoLink {...link} current={page === link.title} onNavigate={setPage} />
                  </li>
                ))}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem value="resources">
            <NavigationMenuTrigger>Resources</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="m-0 grid w-[min(480px,calc(100vw-3rem))] list-none grid-cols-1 gap-0.5 p-0 sm:grid-cols-2">
                {RESOURCES.map((link) => (
                  <li key={link.title}>
                    <DemoLink {...link} current={page === link.title} onNavigate={setPage} />
                  </li>
                ))}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <TopLink title="Pricing" current={page === "Pricing"} onNavigate={setPage} />
          </NavigationMenuItem>
          <NavigationMenuItem>
            <TopLink title="Changelog" current={page === "Changelog"} onNavigate={setPage} />
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
      <div
        className="flex w-full max-w-[420px] flex-col gap-1 rounded-xl bg-bg-2 px-5 py-4 shadow-hairline"
        aria-live="polite"
      >
        <span className="text-[12px] font-medium text-fg-subtle">Current page</span>
        <span className="text-[17px] font-semibold tracking-[-0.01em]">{page}</span>
        <span className="text-sm text-fg-muted">{PAGES[page]}</span>
      </div>
    </div>
  )
}

export default function NavigationMenuPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          height="xl"
          className="items-start"
          code={`<NavigationMenu aria-label="Main">
  <NavigationMenuList>
    <NavigationMenuItem value="product">
      <NavigationMenuTrigger>Product</NavigationMenuTrigger>
      <NavigationMenuContent>
        <NavigationMenuLink href="/analytics" current={page === "Analytics"} title="Analytics" description="…" icon={<ChartLineIcon />} />
      </NavigationMenuContent>
    </NavigationMenuItem>
    <NavigationMenuItem>
      <NavigationMenuTopLink href="/changelog">Changelog</NavigationMenuTopLink>
    </NavigationMenuItem>
  </NavigationMenuList>
</NavigationMenu>`}
        >
          <SiteNavigation />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note>
          Use it for site navigation: groups of ordinary links. For actions, use a dropdown menu.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
