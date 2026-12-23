/**
 * The frame around every catalog page: title, lead, the libraries it is built on, and links to its neighbors.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowLeftIcon, ArrowRightIcon } from "@envoyos/ui/icons"
import { duration, ease } from "@envoyos/ui/lib/motion"
import { motion } from "motion/react"
import { Suspense } from "react"

import { type DocPage, PAGES } from "../registry.ts"
import { PageLink } from "./page-link.tsx"

// A page fades and lifts in on arrival.
const FADE_UP = {
  initial: { opacity: 0, y: 3 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.fast, ease: ease.snappy }
} as const

const FONTS = new Set(["Inter", "JetBrains Mono"])
const SITES: Readonly<Record<string, string>> = { "easing.dev": "https://easing.dev" }

/** Where a "built on" name is documented: ui-sdk's own docs, Google Fonts, or npm. */
function docsOf(name: string): string {
  const site = SITES[name]
  if (site !== undefined) return site
  if (FONTS.has(name)) return `https://fonts.google.com/specimen/${name.replaceAll(" ", "+")}`
  if (name === "@ui-sdk/react") return "https://ui-sdk.dev/docs"

  if (name.startsWith("@ui-sdk/react/")) {
    return `https://ui-sdk.dev/docs/react/components/${name.slice("@ui-sdk/react/".length)}`
  }

  return `https://www.npmjs.com/package/${name}`
}

/**
 * Render a page with its title, lead and previous and next links.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export function PageFrame({ page }: { readonly page: DocPage }) {
  const index = PAGES.indexOf(page)
  const previous = PAGES[index - 1]
  const next = PAGES[index + 1]
  const { meta, Component } = page

  return (
    <motion.article
      key={`${page.section}/${page.slug}`}
      {...FADE_UP}
      className="mx-auto w-full max-w-[960px] px-4 pt-8 pb-20 sm:px-8 lg:pt-10"
    >
      <header className="mb-8 flex flex-col gap-1.5">
        <h1 className="font-display text-2xl leading-8 font-semibold tracking-[-0.02em] text-ink">
          {meta.title}
        </h1>
        {meta.lead ?
          (
            <p className="max-w-[620px] text-[13px] leading-5 text-fg-muted text-pretty">
              {meta.lead}
            </p>
          ) :
          null}
        {meta.uses && meta.uses.length > 0 ?
          (
            <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Built on">
              {meta.uses.map((name) => (
                <li key={name}>
                  <a
                    href={docsOf(name)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-6 items-center rounded-sm bg-pill px-2 font-mono text-[12px] text-fg-muted transition-colors hover:bg-pressed hover:text-fg focus-ring"
                  >
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          ) :
          null}
      </header>

      <div className="flex min-w-0 flex-col gap-9">
        <Suspense fallback={<p role="status" className="min-h-[60vh]">Loading example…</p>}>
          <Component />
        </Suspense>
      </div>

      <nav
        aria-label="Previous and next pages"
        className="mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-8"
      >
        {previous ?
          (
            <PageLink
              page={previous}
              className="group flex min-w-0 flex-col gap-1 rounded-xl bg-bg p-4 shadow-card transition-shadow duration-200 hover:shadow-raised focus-ring dark:bg-bg-2"
            >
              <span className="flex items-center gap-1.5 text-[13px] text-fg-subtle">
                <ArrowLeftIcon
                  className="size-3.5 transition-transform group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
                Previous
              </span>
              <span className="max-w-full truncate font-medium text-fg">{previous.meta.title}</span>
            </PageLink>
          ) :
          <span />}
        {next ?
          (
            <PageLink
              page={next}
              className="group flex min-w-0 flex-col items-end gap-1 rounded-xl bg-bg p-4 text-right shadow-card transition-shadow duration-200 hover:shadow-raised focus-ring dark:bg-bg-2"
            >
              <span className="flex items-center gap-1.5 text-[13px] text-fg-subtle">
                Next
                <ArrowRightIcon
                  className="size-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
              <span className="max-w-full truncate font-medium text-fg">{next.meta.title}</span>
            </PageLink>
          ) :
          null}
      </nav>
    </motion.article>
  )
}
