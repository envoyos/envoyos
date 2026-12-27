/**
 * Settings as rows in one outlined card: the label and a short hint on the left, the control on the right.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Props for `SettingsList`. `title` heads the card and `actions` sits beside it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SettingsListProps = Omit<ComponentProps<"section">, "title"> & {
  readonly title?: ReactNode
  /** One short line under the title. Put anything longer in an `InfoTip`. */
  readonly description?: ReactNode
  readonly actions?: ReactNode
  readonly level?: 2 | 3 | 4
}

/**
 * A titled card of `SettingsRow` children with a line between them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsList(
  { title, description, actions, level = 2, className, children, ...props }: SettingsListProps
) {
  const Heading = `h${level}` as const

  return (
    <section {...props} className={cn("grid min-w-0 gap-2.5", className)}>
      {title || actions ?
        (
          <header className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
            <div className="grid min-w-0 gap-0.5">
              {title ? <Heading className="text-[13px] leading-5 font-medium text-ink">{title}</Heading> : null}
              {description ? <p className="text-xs leading-4 text-pretty text-fg-muted">{description}</p> : null}
            </div>
            {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
          </header>
        ) :
        null}
      <div className="panel-surface min-w-0 divide-y divide-divider overflow-hidden rounded-xl bg-panel shadow-card [--surface:var(--color-panel)]">
        {children}
      </div>
    </section>
  )
}

/**
 * Props for `SettingsRow`. `children` is the control.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SettingsRowProps = Omit<ComponentProps<"div">, "title"> & {
  /** A 16px icon, an app mark or a provider mark. */
  readonly icon?: ReactNode
  readonly title: ReactNode
  /** One short line. Put anything longer in an `InfoTip` beside the title. */
  readonly hint?: ReactNode
  /** Puts a wide control, such as a list or a text area, on its own line under the label. */
  readonly stacked?: boolean
}

/**
 * One setting. The control stays on the label's line and wraps under it only when the card is too narrow for both.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsRow({ icon, title, hint, stacked = false, className, children, ...props }: SettingsRowProps) {
  return (
    <div
      {...props}
      data-slot="settings-row"
      className={cn(
        "flex min-h-13 min-w-0 gap-x-6 gap-y-2.5 px-4 py-2.5 text-[13px]",
        stacked ? "flex-col" : "flex-wrap items-center justify-between",
        className
      )}
    >
      <div className={cn("flex min-w-0 items-center gap-3", !stacked && "flex-[1_1_12rem]")}>
        {icon ?
          <span className="grid size-5 shrink-0 place-items-center text-icon [&>svg]:size-4">{icon}</span> :
          null}
        <div className="grid min-w-0 gap-0.5">
          <span className="flex min-w-0 items-center gap-1 leading-5 font-medium text-fg">{title}</span>
          {hint ? <span className="text-xs leading-4 text-pretty text-fg-muted">{hint}</span> : null}
        </div>
      </div>
      {children === undefined || children === null ?
        null :
        (
          <div className={cn("flex min-w-0 items-center gap-2", !stacked && "max-w-full justify-end")}>
            {children}
          </div>
        )}
    </div>
  )
}
