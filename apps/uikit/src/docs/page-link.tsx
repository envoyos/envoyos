/**
 * A router link to a catalog page.
 * @stability unstable
 * @since 0.0.1
 */
import { Link } from "@tanstack/react-router"
import { type ReactNode, useMemo } from "react"

import type { DocPage } from "../registry.ts"

/**
 * Link to a catalog page by its section and slug. `current` marks it as the page being shown.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export function PageLink({
  page,
  className,
  children,
  current
}: {
  readonly page: DocPage
  readonly className?: string
  readonly children: ReactNode
  readonly current?: boolean
}) {
  const params = useMemo(
    () => ({ section: page.section, slug: page.slug }),
    [page.section, page.slug]
  )

  return (
    <Link
      to="/$section/$slug"
      params={params}
      aria-current={current ? "page" : undefined}
      className={className}
    >
      {children}
    </Link>
  )
}
