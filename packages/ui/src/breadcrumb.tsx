import type { ComponentProps, ReactNode } from "react"

import { ChevronRightIcon, MoreHorizontalIcon } from "lucide-react"

import { cn } from "./lib/cn.ts"

export function Breadcrumb({
  "aria-label": label = "Breadcrumb",
  ...props
}: ComponentProps<"nav">) {
  return <nav aria-label={label} {...props} />
}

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

export function BreadcrumbItem({ className, ...props }: ComponentProps<"li">) {
  return <li {...props} className={cn("inline-flex min-w-0 items-center gap-1", className)} />
}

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

export function BreadcrumbPage({ className, ...props }: ComponentProps<"span">) {
  return <span aria-current="page" {...props} className={cn("max-w-60 truncate font-medium text-fg", className)} />
}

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

/** Stands in for collapsed middle levels. Wrap it in a menu trigger to reveal them. */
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
