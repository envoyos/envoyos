/**
 * Isolate one catalog example without application fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Toaster } from "@envoyos/ui/toast"
import { MotionConfig } from "motion/react"

import type { DocPage } from "../registry.ts"

export default function Preview({ page }: { page: DocPage }) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto grid max-w-[960px] grid-cols-1 gap-8 bg-bg px-4 py-8 sm:px-8">
        <header className="flex flex-wrap items-center gap-3 border-b border-hairline pb-4">
          <h1 className="mr-auto text-lg font-medium">{page.meta.title}</h1>
          <ThemeSwitch className="w-28" />
          <a
            href={location.pathname}
            className="rounded-md px-3 py-1.5 text-sm text-fg-muted hover:bg-hover focus-ring"
          >
            Exit
          </a>
        </header>
        <page.Component />
        <Toaster />
      </main>
    </MotionConfig>
  )
}
