import type { ComponentProps, ReactNode } from "react"

import { cn } from "./lib/cn.ts"

/** An icon in a soft circle: what an empty state is about, at a glance. */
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
 * @category feedback
 * @stability unstable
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
}

/**
 * Pairs a title with a short explanation and optional actions.
 * @category feedback
 * @stability unstable
 * @since 0.0.1
 */
export function Empty({
  title,
  description,
  icon,
  illustration,
  actions,
  className,
  ...props
}: EmptyProps) {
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
      <h3 className="text-[15px] leading-5 font-medium text-fg text-balance">
        {title}
      </h3>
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
