/**
 * Use the section name on collections and the full path on record pages.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@envoyos/ui/breadcrumb"
import type { ReactNode } from "react"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { Page } from "../model/pages.ts"
import { pageInfo, parentOf } from "../model/sidebar.ts"

/**
 * The page heading with a breadcrumb back to the sidebar destination it belongs to.
 * @internal
 */
export function SectionHeading({ page, parent, title, heading, href }: {
  page: Page
  parent: Page
  title: string
  heading: ReactNode
  href: Screen["href"]
}) {
  const [, , Icon] = parentOf(page)
  const [, label] = pageInfo(page)

  return (
    <>
      <Icon size={16} />
      {heading ?
        (
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap text-[13px]">
              {title !== label && (
                <>
                  <BreadcrumbItem className="hidden shrink-0 sm:flex">
                    {parent === page ? title : <BreadcrumbLink href={href(parent)}>{title}</BreadcrumbLink>}
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden sm:block" />
                </>
              )}
              <BreadcrumbItem className="shrink-0">
                <BreadcrumbLink href={href(page)}>{label}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                <h1 tabIndex={-1} className="outline-none">
                  <BreadcrumbPage className="block max-w-none">{heading}</BreadcrumbPage>
                </h1>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) :
        <h1 tabIndex={-1} className="outline-none">{title}</h1>}
    </>
  )
}
