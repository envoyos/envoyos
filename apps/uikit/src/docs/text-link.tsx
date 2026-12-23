/**
 * A router link to a catalog page from running text. Its own module, so only the pages that use it load it.
 * @stability unstable
 * @since 0.0.1
 */
import { Link } from "@tanstack/react-router"
import { type ReactNode, useMemo } from "react"

import type { DocPage } from "../registry.ts"

/**
 * Link to a catalog page from running text, such as a note. A router link, so it keeps the app loaded.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export function TextLink({ section, slug, children }: {
  readonly section: DocPage["section"]
  readonly slug: string
  readonly children: ReactNode
}) {
  const params = useMemo(() => ({ section, slug }), [section, slug])

  return (
    <Link to="/$section/$slug" params={params} className="rounded-xs focus-ring">
      {children}
    </Link>
  )
}
