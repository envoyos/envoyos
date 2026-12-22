/**
 * Navigation menu example: site navigation with two panels and two plain links.
 * @stability unstable
 * @since 0.0.1
 */
import { type MouseEvent, useState } from "react"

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
]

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
]

const TOP_LINKS = [
  { title: "Pricing", description: "Free for 3 seats, then $12 a seat each month." },
  { title: "Changelog", description: "What shipped this week, and what changed." }
]

const PAGES = [...PRODUCT, ...RESOURCES, ...TOP_LINKS]

/**
 * Site navigation with two panels and two plain links.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SiteNavigation() {
  const [page, setPage] = useState("Analytics")
  const current = PAGES.find((link) => link.title === page)

  // The demo navigates in place; in an app, the href (or your router's link) does.
  const navigate = (event: MouseEvent<HTMLAnchorElement>, title: string) => {
    event.preventDefault()
    setPage(title)
  }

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
                    <NavigationMenuLink
                      href="#basic"
                      current={page === link.title}
                      title={link.title}
                      description={link.description}
                      icon={link.icon}
                      onClick={(event) => navigate(event, link.title)}
                    />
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
                    <NavigationMenuLink
                      href="#basic"
                      current={page === link.title}
                      title={link.title}
                      description={link.description}
                      icon={link.icon}
                      onClick={(event) => navigate(event, link.title)}
                    />
                  </li>
                ))}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          {TOP_LINKS.map((link) => (
            <NavigationMenuItem key={link.title}>
              <NavigationMenuTopLink
                href="#basic"
                current={page === link.title}
                onClick={(event) => navigate(event, link.title)}
              >
                {link.title}
              </NavigationMenuTopLink>
            </NavigationMenuItem>
          ))}
        </NavigationMenuList>
      </NavigationMenu>
      <div
        className="flex w-full max-w-[420px] flex-col gap-1 rounded-xl bg-bg-2 px-5 py-4 shadow-hairline"
        aria-live="polite"
      >
        <span className="text-[12px] font-medium text-fg-subtle">Current page</span>
        <span className="text-[17px] font-semibold tracking-[-0.01em]">{page}</span>
        <span className="text-sm text-fg-muted">{current?.description}</span>
      </div>
    </div>
  )
}
