/**
 * Catalog index with live foundation samples and grouped links to every example.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  ArrowUpRightIcon,
  AudioLinesIcon,
  ChartSplineIcon,
  CommandIcon,
  MoveHorizontalIcon,
  OrbitIcon
} from "lucide-react"
import { motion } from "motion/react"

import { FADE_UP, staggered } from "../docs/motion.ts"
import { PageLink } from "../docs/page-link.tsx"
import { groupsOf, PAGES } from "../registry.ts"
import { Mark } from "./logo.tsx"

const foundations = PAGES.filter(({ section }) => section === "brand" || section === "foundations")

function Sample({ slug }: { readonly slug: string }) {
  switch (slug) {
    case "logo":
      return <Mark size={23} />
    case "colors":
      return (
        <span className="flex -space-x-2">
          <span className="size-4 rounded-full bg-accent-400" />
          <span className="size-4 rounded-full bg-accent" />
          <span className="size-4 rounded-full bg-accent-700" />
        </span>
      )
    case "typography":
      return <span className="font-display text-xl font-medium tracking-tight">Aa</span>
    case "radius":
      return <span className="size-5 rounded-tr-xl border-t-2 border-r-2 border-current" />
    case "spacing":
      return <MoveHorizontalIcon size={23} />
    case "icons":
      return <CommandIcon size={19} />
    case "motion":
      return <OrbitIcon size={21} />
    case "easing":
      return <ChartSplineIcon size={22} />
    case "haptics":
      return <AudioLinesIcon size={22} />
  }
}

/**
 * Resolves the catalog from registered page metadata in sidebar order.
 *
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function Home() {
  return (
    <div className="mx-auto w-full max-w-[920px] px-4 pt-12 pb-24 sm:px-8 lg:pt-16">
      <motion.header {...FADE_UP} className="flex items-center gap-3">
        <h1 className="font-display text-[34px] font-medium tracking-[-0.035em] text-fg">EnvoyOS UI</h1>
        <span className="rounded-sm bg-pill px-2 py-1 font-mono text-xs text-fg-muted">0.0.1</span>
        <a className="ms-auto rounded-sm px-2 py-1 text-sm text-fg-muted hover:bg-hover focus-ring" href="/?preview">
          Preview
        </a>
      </motion.header>

      <section className="mt-10">
        <h2 className="mb-4 text-sm font-medium text-fg-muted">Brand and foundations</h2>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {foundations.map((page, index) => (
            <motion.li key={page.slug} {...staggered(index)}>
              <PageLink
                page={page}
                className="group flex h-full items-center gap-2.5 rounded-lg bg-bg p-3 text-sm font-medium shadow-card transition-[background-color,box-shadow] hover:bg-bg-2 hover:shadow-raised focus-ring sm:gap-4 sm:p-4 dark:bg-bg-2 dark:hover:bg-field"
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center text-fg-muted transition-colors group-hover:text-fg sm:size-10"
                >
                  <Sample slug={page.slug} />
                </span>
                <span className="min-w-0 text-pretty">{page.meta.title}</span>
                <ArrowUpRightIcon
                  aria-hidden="true"
                  className="ms-auto hidden size-3.5 shrink-0 text-icon opacity-0 transition-opacity group-hover:opacity-100 sm:block"
                />
              </PageLink>
            </motion.li>
          ))}
        </ul>
      </section>

      {(["components", "product"] as const).map((section) => (
        <section key={section} className="mt-12">
          <h2 className="mb-6 border-b border-hairline pb-3 text-lg font-medium tracking-tight">
            {section === "components" ? "Components" : "Product examples"}
          </h2>
          <div className="columns-2 gap-5 sm:columns-3 sm:gap-8">
            {groupsOf(section).map(({ group, pages }) => (
              <div key={group} className="break-inside-avoid pb-7">
                <h3 className="mb-2 text-[13px] font-medium text-fg-subtle">{group}</h3>
                <ul>
                  {pages.map((page) => (
                    <li key={page.slug}>
                      <PageLink
                        page={page}
                        className="-mx-2 flex min-h-9 items-center rounded-sm px-2 text-sm text-fg transition-colors hover:bg-hover focus-ring pointer-coarse:min-h-11"
                      >
                        {page.meta.title}
                      </PageLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
