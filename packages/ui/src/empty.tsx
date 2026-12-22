/**
 * Empty state: a title with optional icon or illustration, description and actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { cn } from "./lib/cn.ts"

/**
 * An icon in a soft circle: what an empty state is about, at a glance.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EmptyIcon({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full bg-bg-2 text-icon shadow-hairline dark:bg-bg-3 [&_svg]:size-5",
        className
      )}
    >
      {children}
    </span>
  )
}

/**
 * Supply a drawing for a full page or an icon for a compact placeholder.
 * @stability unstable
 * @category feedback
 * @since 0.0.1
 */
export type EmptyProps = Omit<ComponentProps<"div">, "title"> & {
  readonly title: ReactNode
  readonly description?: ReactNode
  /** A drawing such as `<IllustrationInbox />`, shown above a start-aligned title. */
  readonly illustration?: ReactNode
  /** An icon, shown in a soft circle above the title. */
  readonly icon?: ReactNode
  readonly actions?: ReactNode
  /** The title's heading level in the page outline. */
  readonly level?: 2 | 3 | 4
}

/**
 * Pairs a title with a short explanation and optional actions.
 * @stability unstable
 * @category feedback
 * @since 0.0.1
 */
export function Empty({
  title,
  description,
  icon,
  illustration,
  actions,
  level = 3,
  className,
  ...props
}: EmptyProps) {
  const Heading = `h${level}` as const

  return (
    <div
      {...props}
      className={cn(
        "flex flex-col gap-2 px-6 py-10",
        illustration ? "w-full max-w-[388px] items-start text-start" : "items-center text-center",
        className
      )}
    >
      {illustration
        ? <div className="mb-3 flex">{illustration}</div>
        : icon === undefined
        ? null
        : <EmptyIcon className="mb-0.5">{icon}</EmptyIcon>}
      <Heading className="text-[15px] leading-5 font-medium text-fg text-balance">
        {title}
      </Heading>
      {description ?
        (
          <p className="max-w-[340px] text-[13px] leading-[18px] text-fg-muted text-pretty">
            {description}
          </p>
        ) :
        null}
      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  )
}
