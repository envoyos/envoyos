import { ArrowLeftIcon, ArrowRightIcon } from "@envoyos/ui/icons"
import { motion } from "motion/react"
import { Suspense } from "react"

import { type DocPage, PAGES } from "../registry.ts"
import { FADE_UP } from "./motion.ts"
import { PageLink } from "./page-link.tsx"

const FONTS = new Set(["Inter", "Inter Tight", "JetBrains Mono"])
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

export function PageFrame({ page }: { readonly page: DocPage }) {
  const index = PAGES.indexOf(page)
  const previous = PAGES[index - 1]
  const next = PAGES[index + 1]
  const { meta, Component } = page

  return (
    <motion.article
      key={`${page.section}/${page.slug}`}
      {...FADE_UP}
      className="mx-auto w-full max-w-[960px] px-4 pt-12 pb-24 sm:px-8 lg:pt-12"
    >
      <header className="mb-10 flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-sm font-medium text-fg-subtle">
          <span>{meta.group}</span>
          <a
            className="rounded-sm px-2 py-1 hover:bg-hover focus-ring"
            href={"/?preview=" + page.section + "/" + page.slug}
          >
            Preview
          </a>
        </div>
        <h1 className="font-display text-[30px] leading-9 font-medium tracking-[-0.03em] text-fg sm:text-[34px] sm:leading-10">
          {meta.title}
        </h1>
        {meta.lead ?
          (
            <p className="max-w-[620px] text-[15px] leading-6 text-fg-muted text-pretty">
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

      <div className="flex flex-col gap-12">
        <Suspense fallback={<p role="status">Loading example…</p>}>
          <Component />
        </Suspense>
      </div>

      <nav
        aria-label="Pager"
        className="mt-24 grid grid-cols-2 gap-3 border-t border-hairline pt-8"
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
