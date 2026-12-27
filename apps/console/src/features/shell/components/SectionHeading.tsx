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
import { IconButton } from "@envoyos/ui/icon-button"
import { ArrowLeftIcon } from "@envoyos/ui/icons"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { Page } from "../model/pages.ts"
import { pageInfo, parentOf } from "../model/sidebar.ts"

/**
 * The page heading with a breadcrumb back to the sidebar destination it belongs to.
 * @internal
 */
export function SectionHeading({ page, parent, title, heading, titled, href, close }: {
  page: Page
  parent: Page
  title: string
  /** The open record's name. */
  heading: string | undefined
  /** The page draws the record's name as its own heading, so the breadcrumb adds none. */
  titled: boolean
  href: Screen["href"]
  close: () => void
}) {
  const [, , Icon] = parentOf(page)
  const [, label] = pageInfo(page)

  return (
    <>
      {heading
        ? (
          <IconButton aria-label="Back" onClick={close}>
            <ArrowLeftIcon size={16} />
          </IconButton>
        )
        : <Icon size={16} />}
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
                {titled ?
                  <BreadcrumbPage className="block max-w-none truncate">{heading}</BreadcrumbPage> :
                  (
                    <h1 tabIndex={-1} className="outline-none">
                      <BreadcrumbPage className="block max-w-none truncate">{heading}</BreadcrumbPage>
                    </h1>
                  )}
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) :
        <h1 tabIndex={-1} className="outline-none">{title}</h1>}
    </>
  )
}
