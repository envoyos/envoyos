import { type ReactNode, useMemo } from "react"

import { Link } from "@tanstack/react-router"

import type { DocPage } from "../registry.ts"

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
