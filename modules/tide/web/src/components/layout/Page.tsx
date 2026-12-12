import { cn } from "@envoyos/tide-ui/lib/cn"
import type { ReactNode } from "react"

function PageHeader(
  { title, sub, actions }: { readonly title: string; readonly sub: ReactNode; readonly actions: ReactNode }
) {
  return (
    <header className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="grid min-w-0">
        <h1 className="truncate text-[21px] leading-7 font-bold tracking-[-0.02em] text-fg">{title}</h1>
        {sub === undefined ?
          null :
          <div className="truncate text-[14px] leading-5 text-fg-muted">{sub}</div>}
      </div>
      {actions === undefined ? null : <div className="flex max-w-full flex-wrap items-center gap-1.5">{actions}</div>}
    </header>
  )
}

export function Page({
  title,
  sub,
  actions,
  width = "full",
  children
}: {
  readonly title: string
  /** Under the title: a breadcrumb, or the one number that matters as a line ("9 waiting"). */
  readonly sub?: ReactNode
  /** The screen's own action, at the title's end. */
  readonly actions?: ReactNode
  /** `column`: one column framed like X's timeline (Suggestions). */
  readonly width?: "full" | "column"
  readonly children: ReactNode
}) {
  return (
    <div
      className={cn(
        "grid w-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 px-4 pt-4 pb-28 md:pb-12",
        width === "column" ?
          "mx-auto max-w-[720px] pt-0 md:border-x md:border-divider" :
          "md:px-6 md:pt-5 xl:px-8"
      )}
    >
      {width === "column"
        ? <h1 className="sr-only">{title}</h1>
        : <PageHeader title={title} sub={sub} actions={actions} />}
      {children}
    </div>
  )
}
