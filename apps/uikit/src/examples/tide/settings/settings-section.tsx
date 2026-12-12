import { type ReactNode, useId } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/**
 * A group of settings, named by its title: the title and one line on what it is for, with `action`
 * level with the title (a button, a status), then its rows. Groups share the page background.
 */
export function SettingsSection({
  title,
  description,
  action,
  children,
  className
}: {
  readonly title: string
  readonly description?: ReactNode
  readonly action?: ReactNode
  readonly children?: ReactNode
  readonly className?: string
}) {
  const heading = useId()
  return (
    <section
      aria-labelledby={heading}
      className={cn("min-w-0 not-first:border-t not-first:border-border not-first:pt-5", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-2">
        <div className="grid min-w-0 flex-[1_1_240px] gap-0.5">
          <h2 id={heading} className="text-[17px] leading-6 font-semibold tracking-[-0.01em] text-fg">{title}</h2>
          {description === undefined ?
            null :
            <p className="text-sm leading-5 text-fg-muted text-pretty">{description}</p>}
        </div>
        {action === undefined ? null : <div className="flex max-w-full flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  )
}

/**
 * One setting in a {@link SettingsSection}: an small icon (or an avatar), its title (with a status pill beside it) and
 * one quiet line, and what it offers on the right. A wide control (`stack`: a field, a pair of buttons) drops under
 * the words on a phone; a small one (a switch, a menu) stays beside them.
 */
export function SettingsRow({
  title,
  description,
  icon,
  media,
  stack = false,
  children,
  className
}: {
  readonly title: ReactNode
  readonly description?: ReactNode
  /** A lucide icon, shown in a 24px slot. */
  readonly icon?: ReactNode
  /** Shown as it is in the icon's place: an avatar. */
  readonly media?: ReactNode
  readonly stack?: boolean
  readonly children?: ReactNode
  readonly className?: string
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-x-4 gap-y-2.5 py-3",
        stack && "flex-wrap",
        className
      )}
    >
      <div className={cn("flex min-w-0 items-center gap-3", stack ? "flex-[1_1_240px]" : "flex-1")}>
        {media === undefined ? null : <span className="shrink-0">{media}</span>}
        {icon === undefined ? null : (
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center text-fg [&_svg]:size-5"
          >
            {icon}
          </span>
        )}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-5 font-semibold text-fg">
            {title}
          </div>
          {description === undefined ?
            null :
            <div className="text-sm leading-5 text-fg-muted text-pretty">{description}</div>}
        </div>
      </div>
      {children === undefined ?
        null :
        (
          <div className={cn("flex max-w-full min-w-0 shrink-0 items-center gap-2", stack && "max-sm:w-full")}>
            {children}
          </div>
        )}
    </div>
  )
}
