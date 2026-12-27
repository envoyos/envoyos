/**
 * The parts every built-in widget is made of, so they line up on the desktop: a quiet heading at the top and one large
 * figure at the bottom.
 * @stability unstable
 * @since 0.0.1
 */
import type { ClockIcon } from "@envoyos/ui/icons"
import type { ReactNode } from "react"

/**
 * A widget's column: the heading holds the top edge and the last child the bottom edge.
 * @internal
 */
export const column = "flex h-full min-h-fit w-full flex-col justify-between gap-2 text-left"

/**
 * The size of a widget's main figure. It follows the shorter side of the tile, so a larger tile shows a larger figure
 * instead of more empty space.
 * @internal
 */
export const figure =
  "text-[clamp(28px,34cqmin,120px)] leading-[.95] font-medium tracking-[-.045em] whitespace-nowrap tabular-nums"

/** @internal */
export function WidgetHead({ icon: Icon, tone, title, children }: {
  icon: typeof ClockIcon
  tone: string
  title: string
  /** Stays at the end of the line. */
  children?: ReactNode
}) {
  return (
    <span className="flex min-h-5 w-full min-w-0 items-center gap-1.5 text-xs leading-4 font-medium">
      <Icon aria-hidden="true" size={15} className={"shrink-0 " + tone} />
      <span className="min-w-0 truncate opacity-85" title={title}>{title}</span>
      {children && <span className="ms-auto shrink-0">{children}</span>}
    </span>
  )
}

/**
 * The size of a figure made of words or a long value. It is smaller, so "Offline" still fits the narrowest tile.
 * @internal
 */
export const words =
  "text-[clamp(20px,22cqmin,72px)] leading-none font-medium tracking-[-.035em] whitespace-nowrap tabular-nums"

/**
 * The main figure with its unit beside it and one line under it.
 * @internal
 */
export function Figure({ value, unit, detail, className = figure }: {
  value: ReactNode
  unit?: ReactNode
  detail?: ReactNode
  className?: string
}) {
  return (
    <span className="grid min-w-0 grid-cols-1 gap-1 tall:gap-2">
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className={className}>{value}</span>
        {unit && <span className="min-w-0 truncate text-[13px] font-medium opacity-75 tall:text-base">{unit}</span>}
      </span>
      {detail && <span className="line-clamp-2 min-w-0 text-xs leading-4 opacity-75 tall:text-[13px]">{detail}</span>}
    </span>
  )
}

/**
 * A formatted time with its day period ("PM", "午後") set small. The period is the only run of letters in it.
 * @internal
 */
export function TimeText({ value }: { value: string }) {
  return value.split(/(\s*\p{L}[\p{L}.]*\s*)/u).map((part, index) =>
    index % 2 ? <span key={index} className="text-[.4em] tracking-tight opacity-80">{part}</span> : part
  )
}

/**
 * What a widget shows before it has anything to show: what it does, and the control that starts it.
 * @internal
 */
export function Invite({ icon: Icon, text, children }: {
  icon: typeof ClockIcon
  text: string
  children: ReactNode
}) {
  return (
    <>
      <span aria-hidden="true" className="hidden min-h-0 flex-1 place-items-center tall:grid">
        <Icon className="size-[30cqmin] opacity-15" strokeWidth={1} />
      </span>
      <p className="text-xs text-pretty opacity-75 narrow:hidden tall:text-[13px]">{text}</p>
      <span className="flex">{children}</span>
    </>
  )
}

/**
 * One line of a list: a name, and a quiet value at the end.
 * @internal
 */
export function WidgetRow({ mark, name, value }: { mark?: ReactNode; name: string; value?: ReactNode }) {
  return (
    <span className="flex h-6 min-w-0 shrink-0 items-center gap-2 text-xs tall:h-8 tall:text-[13px]">
      {mark}
      <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
      {value && <span className="max-w-1/2 shrink-0 truncate opacity-70 tabular-nums narrow:hidden">{value}</span>}
    </span>
  )
}
