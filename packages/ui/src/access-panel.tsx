/**
 * Single-task layout for independent sign-in and recipient documents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { DropMark } from "./logo.tsx"
import { ThemeSwitch } from "./theme.tsx"

/**
 * Keeps owner navigation out of public pages. Theme preference stays on this origin.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessPanel({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-sidebar px-4 py-10 text-fg">
      <div className="access-panel grid w-full min-w-0 max-w-md gap-4 rounded-xl bg-bg p-5 text-sm leading-6 shadow-card sm:p-8">
        <header className="mb-2 grid gap-5">
          <div className="flex items-center justify-between">
            <DropMark size={28} />
            <ThemeSwitch className="w-28" />
          </div>
          <h1 className="font-display text-2xl font-medium tracking-tight">{title}</h1>
        </header>
        {children}
      </div>
    </main>
  )
}
