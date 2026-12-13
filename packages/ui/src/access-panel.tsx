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
export function AccessPanel(
  { title, children, embedded = false }: {
    readonly title?: string
    readonly children: ReactNode
    readonly embedded?: boolean
  }
) {
  const Container = embedded ? "section" : "main"
  return (
    <Container className="access-shell" data-embedded={embedded || undefined}>
      <header>
        <span>
          <BrandMark size={24} />workspace
        </span>
        <ThemeSwitch className="w-28" />
      </header>
      <div className="access-panel">
        {title && <h1>{title}</h1>}
        {children}
      </div>
    </Container>
  )
}
