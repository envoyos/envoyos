import { ArrowUpRightIcon } from "lucide-react"
import { motion } from "motion/react"

import { FADE_UP, staggered } from "../docs/motion.ts"
import { PageLink } from "../docs/page-link.tsx"
import { PAGES, SECTIONS } from "../registry.ts"
import { Mark } from "./logo.tsx"

export function Home() {
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 pt-16 pb-24 sm:px-8 lg:pt-24">
      <motion.div {...FADE_UP} className="flex flex-col gap-5">
        <Mark size={44} />
        <h1 className="font-display text-[52px] leading-[56px] font-medium tracking-[-0.035em] text-fg text-balance">
          tide UI
        </h1>
        <p className="max-w-[560px] text-[17px] leading-[26px] text-fg-muted">
          The components, tokens and motion behind tide. Built on{" "}
          <a
            href="https://ui-sdk.dev"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-fg underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-fg"
          >
            ui-sdk
          </a>.
        </p>
      </motion.div>

      {SECTIONS.map((section) => {
        const pages = PAGES.filter((page) => page.section === section.id)
        return (
          <section key={section.id} className="mt-16">
            <h2 className="mb-5 text-[13px] font-semibold tracking-[0.06em] text-fg-subtle uppercase">
              {section.label}
            </h2>
            <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
              {pages.map((page, index) => (
                <motion.li key={page.slug} {...staggered(index)}>
                  <PageLink
                    page={page}
                    className="group flex h-full flex-col gap-1 rounded-xl bg-bg p-4 shadow-card transition-shadow dark:bg-bg-2 duration-200 hover:shadow-raised focus-ring"
                  >
                    <span className="flex items-start justify-between gap-2 leading-5 font-medium text-fg">
                      <span className="min-w-0 text-pretty">{page.meta.title}</span>
                      <ArrowUpRightIcon
                        className="mt-0.5 hidden size-4 shrink-0 text-icon opacity-0 sm:block transition-[opacity,translate] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </span>
                    {/* A group named like its only page (Logo, Motion) would just repeat the title. */}
                    {page.meta.group === page.meta.title ?
                      null :
                      <span className="truncate text-[13px] text-fg-subtle">{page.meta.group}</span>}
                  </PageLink>
                </motion.li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
