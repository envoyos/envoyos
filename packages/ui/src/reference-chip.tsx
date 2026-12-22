/**
 * An inline chip for a record in another app: its app icon and title, or why it cannot be shown.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { CircleAlertIcon, LinkIcon, LockIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"

/**
 * What the chip shows. `ok` needs a `title`. The others name why there is no title.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ReferenceChipState = "loading" | "ok" | "missing" | "denied" | "unavailable"

/**
 * Props for `ReferenceChip`. `href` makes an `ok` chip a link. `stale` marks a title that may be out of date.
 * `labels` replaces the English text of the states without a title.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ReferenceChipProps = Omit<ComponentProps<"span">, "title"> & {
  readonly state: ReferenceChipState
  readonly title?: string | undefined
  readonly app?: string | undefined
  readonly icon?: string | undefined
  readonly href?: string | undefined
  readonly stale?: boolean | undefined
  readonly labels?: Partial<Record<Exclude<ReferenceChipState, "ok">, string>> | undefined
}

const defaults = {
  loading: "Loading",
  missing: "Not found",
  denied: "No access",
  unavailable: "Unavailable"
} as const

const shell =
  "inline-flex h-6 max-w-64 items-center gap-1.5 rounded-md bg-field px-1.5 align-middle text-sm text-fg shadow-hairline"

/**
 * Shows one reference inline. A chip without a title reserves the same height, so text around it does not move when
 * the title arrives. The app name is the accessible prefix, so a screen reader hears which app the record lives in.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReferenceChip({
  state,
  title,
  app,
  icon,
  href,
  stale = false,
  labels,
  className,
  ...props
}: ReferenceChipProps) {
  const text = state === "ok" ? title ?? "" : labels?.[state] ?? defaults[state]
  const mark = icon ?
    <img src={icon} alt="" className="size-4 shrink-0 rounded-sm" /> :
    state === "denied" ?
    <LockIcon aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" /> :
    state === "ok" ?
    <LinkIcon aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" /> :
    <CircleAlertIcon aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" />
  const body = (
    <>
      {mark}
      {app ? <span className="sr-only">{app + ": "}</span> : null}
      <span
        className={cn(
          "min-w-0 truncate",
          state !== "ok" && "text-fg-muted",
          state === "loading" && "motion-safe:animate-pulse"
        )}
      >
        {text}
      </span>
      {stale ? <span className="sr-only">(may be out of date)</span> : null}
    </>
  )

  if (state === "ok" && href) {
    return (
      <span {...props} data-slot="reference-chip" data-state={state} className={cn(shell, className)}>
        <a href={href} className="inline-flex min-w-0 items-center gap-1.5 outline-none focus-ring rounded-sm">
          {body}
        </a>
      </span>
    )
  }

  return (
    <span
      {...props}
      data-slot="reference-chip"
      data-state={state}
      aria-busy={state === "loading" || undefined}
      className={cn(shell, className)}
    >
      {body}
    </span>
  )
}
