import type { ComponentProps, ReactNode } from "react"

import { cn } from "./lib/cn.ts"

/** A lucide icon in a soft circle: what an empty state is about, at a glance. */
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

export type EmptyProps = Omit<ComponentProps<"div">, "title"> & {
  readonly title: ReactNode
  readonly description?: ReactNode
  /** A lucide icon, shown in a soft circle above the title. */
  readonly icon?: ReactNode
  readonly actions?: ReactNode
}

export function Empty({
  title,
  description,
  icon,
  actions,
  className,
  ...props
}: EmptyProps) {
  return (
    <div
      {...props}
      className={cn("flex flex-col items-center gap-3 px-6 py-10 text-center", className)}
    >
      {icon === undefined ? null : <EmptyIcon className="mb-0.5">{icon}</EmptyIcon>}
      <h3 className="font-display text-xl leading-6 font-semibold tracking-[-0.02em] text-fg text-balance">
        {title}
      </h3>
      {description ?
        (
          <p className="max-w-[340px] text-[15px] leading-[22px] text-fg-muted text-pretty">
            {description}
          </p>
        ) :
        null}
      {actions ? <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  )
}
