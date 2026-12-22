/**
 * Breadcrumb trail parts: the navigation landmark, list, items, links, current page, separator and ellipsis.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { ChevronRightIcon, MoreHorizontalIcon } from "./icons.tsx"

import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"

/**
 * The `nav` landmark that wraps a breadcrumb trail. It is labeled "Breadcrumb", or the `breadcrumb` label, unless you
 * pass `aria-label`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Breadcrumb({ "aria-label": label, ...props }: ComponentProps<"nav">) {
  const labels = useUiLabels()

  return <nav aria-label={label ?? labels.breadcrumb ?? "Breadcrumb"} {...props} />
}

/**
 * The ordered list of trail items. It wraps onto more lines when the trail is wider than its container.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbList({ className, ...props }: ComponentProps<"ol">) {
  return (
    <ol
      {...props}
      className={cn(
        "m-0 flex list-none flex-wrap items-center gap-x-1 gap-y-0.5 p-0 text-[15px] leading-5 text-fg-muted",
        className
      )}
    />
  )
}

/**
 * One level of the trail, holding a link or the current page. Pair each with a `BreadcrumbSeparator`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbItem({ className, ...props }: ComponentProps<"li">) {
  return <li {...props} className={cn("inline-flex min-w-0 items-center gap-1", className)} />
}

/**
 * A link to an ancestor level. Long text truncates with an ellipsis at 15rem.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbLink({ className, children, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      className={cn(
        "-mx-1.5 max-w-60 truncate rounded-xs px-1.5 py-0.5 font-medium text-fg-muted no-underline outline-none transition-colors duration-100 hover:bg-hover hover:text-fg focus-ring active:bg-pressed",
        className
      )}
    >
      {children}
    </a>
  )
}

/**
 * The current page, marked `aria-current="page"`. Long text truncates with an ellipsis at 15rem.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbPage({ className, ...props }: ComponentProps<"span">) {
  return <span aria-current="page" {...props} className={cn("max-w-60 truncate font-medium text-fg", className)} />
}

/**
 * A list item between levels, hidden from assistive technology. It shows a chevron unless you pass `children`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbSeparator({
  className,
  children
}: {
  readonly className?: string
  readonly children?: ReactNode
}) {
  return (
    <li
      role="presentation"
      aria-hidden="true"
      className={cn("inline-flex shrink-0 text-icon [&_svg]:size-3.5", className)}
    >
      {children ?? <ChevronRightIcon />}
    </li>
  )
}

/**
 * Stands in for collapsed middle levels. Wrap it in a menu trigger to reveal them.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function BreadcrumbEllipsis({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cn(
        "grid size-7 place-items-center rounded-xs text-icon-strong [&_svg]:size-4",
        className
      )}
    >
      <MoreHorizontalIcon />
    </span>
  )
}
