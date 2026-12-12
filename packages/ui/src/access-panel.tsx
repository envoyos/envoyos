/**
 * Single-task layout for independent sign-in and recipient documents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { BrandMark } from "./logo.tsx"
import { ThemeSwitch } from "./theme.tsx"

/**
 * Keeps owner navigation out of public pages. Theme preference stays on this origin.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessPanel({ title, children }: { readonly title?: string; readonly children: ReactNode }) {
  return (
    <main className="access-shell">
      <header>
        <span>
          <BrandMark size={24} />envoyos
        </span>
        <ThemeSwitch className="w-28" />
      </header>
      <div className="access-panel">
        {title && <h1>{title}</h1>}
        {children}
      </div>
    </main>
  )
}
