/**
 * A titled panel for one part of an app's or the platform's settings.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemIcon } from "@envoyos/ui/icons"
import type { ReactNode } from "react"

/**
 * A bordered section with an icon, a title, an optional header action and its content.
 * @internal
 */
export function ApplicationPanel({ icon: Icon, title, action, children }: {
  icon: SystemIcon
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-panel/50 px-4 py-2">
        <h3 className="flex items-center gap-2 font-medium">
          <Icon size={15} className="text-fg-muted" />
          {title}
        </h3>
        {action}
      </header>
      {children}
    </section>
  )
}
