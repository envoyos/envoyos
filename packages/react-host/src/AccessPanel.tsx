/**
 * Single-task layout for independent sign-in and recipient documents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { ThemeSwitch } from "@envoyos/ui/theme"

import { identity, IdentityMark } from "./IdentityMark.tsx"

/**
 * Keeps owner navigation out of public pages. Theme preference stays on this origin.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessPanel(
  { title, children, embedded = false, app = "auth", showHeader = true }: {
    readonly app?: string
    readonly title?: string
    readonly children: ReactNode
    readonly embedded?: boolean
    readonly showHeader?: boolean
  }
) {
  const Container = embedded ? "section" : "main"
  return (
    <Container className="access-shell" data-embedded={embedded || undefined}>
      {showHeader && (
        <header>
          <span>
            <IdentityMark app={app} size={24} />
            <span className="truncate">{identity?.name ?? "Workspace"}</span>
          </span>
          <ThemeSwitch className="w-28" />
        </header>
      )}
      <div className="access-panel">
        {title && <h1>{title}</h1>}
        {children}
      </div>
      <AccessFooter />
    </Container>
  )
}

/**
 * Public contact and policy links configured by the workspace owner.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AccessFooter() {
  if (!identity?.privacy && !identity?.terms && !identity?.support && !identity?.contact) return null

  return (
    <footer className="flex flex-wrap justify-center gap-4 px-4 pb-4 text-xs text-fg-muted [&_a:hover]:underline [&_a]:focus-ring">
      {identity.support && <a href={identity.support} rel="noreferrer">Support</a>}
      {identity.contact && <a href={"mailto:" + identity.contact}>Contact</a>}
      {identity.privacy && <a href={identity.privacy} rel="noreferrer">Privacy</a>}
      {identity.terms && <a href={identity.terms} rel="noreferrer">Terms</a>}
    </footer>
  )
}
