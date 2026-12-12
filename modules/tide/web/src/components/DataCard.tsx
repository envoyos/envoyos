import { cn } from "@envoyos/tide-ui/lib/cn"
import { type ReactNode, useId } from "react"

/**
 * A titled card of data (Results, Feed): its heading and one quiet line under it on the left, a control or a link on
 * the right, then the content. Controls wrap under the heading on small screens.
 */
export function DataCard({
  title,
  line,
  action,
  children,
  className
}: {
  readonly title: string
  readonly line?: ReactNode
  readonly action?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-4 rounded-2xl border border-divider bg-bg-2 p-4 sm:p-5", className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="text-[16px] leading-6 font-semibold text-fg">{title}</h2>
          {line === undefined ? null : <p className="text-[13px] leading-[18px] text-fg-muted text-pretty">{line}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}
