/**
 * An inline chip for a record in another app: its app icon and title, or why it cannot be shown.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { CircleAlertIcon, ClockIcon, LinkIcon, LockIcon } from "./icons.tsx"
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
 * `labels` replaces the English text of the states without a title, of an `ok` record without one (`untitled`) and
 * of the stale note (`stale`).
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
  readonly labels?: Partial<Record<Exclude<ReferenceChipState, "ok"> | "untitled" | "stale", string>> | undefined
}

const defaults = {
  loading: "Loading",
  missing: "Not found",
  denied: "No access",
  unavailable: "Unavailable",
  untitled: "Untitled",
  stale: "(may be out of date)"
} as const

const shell = "inline-flex h-6 max-w-64 items-center rounded-md bg-field align-middle text-sm text-fg shadow-hairline"
const inner = "inline-flex h-full min-w-0 items-center gap-1.5 px-1.5"
const glyph = "size-3.5 shrink-0 text-fg-muted"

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
  const text = state === "ok" ? title || (labels?.untitled ?? defaults.untitled) : labels?.[state] ?? defaults[state]
  // The app icon replaces only the link glyph; a state without a title keeps its own glyph beside the icon.
  const stateMark = state === "denied" ?
    <LockIcon aria-hidden="true" className={glyph} /> :
    state === "ok" || state === "loading" ?
    null :
    <CircleAlertIcon aria-hidden="true" className={glyph} />
  const body = (
    <>
      {icon ?
        <img src={icon} alt="" className="size-4 shrink-0 rounded-sm" /> :
        stateMark ?? <LinkIcon aria-hidden="true" className={glyph} />}
      {icon ? stateMark : null}
      {app ? <span className="sr-only">{app + ": "}</span> : null}
      <span
        className={cn(
          "min-w-0 truncate",
          (state !== "ok" || stale) && "text-fg-muted",
          state === "loading" && "motion-safe:animate-pulse"
        )}
      >
        {text}
      </span>
      {stale ?
        (
          <>
            <ClockIcon aria-hidden="true" data-stale="" className={glyph} />
            <span className="sr-only">{labels?.stale ?? defaults.stale}</span>
          </>
        ) :
        null}
    </>
  )

  if (state === "ok" && href) {
    return (
      <span {...props} data-slot="reference-chip" data-state={state} className={cn(shell, className)}>
        <a href={href} className={cn(inner, "rounded-md outline-none focus-ring")}>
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
      className={cn(shell, className)}
    >
      <span className={inner}>{body}</span>
    </span>
  )
}
