import { type ReactNode, useCallback, useMemo, useRef, useState } from "react"

import { CheckIcon, CopyIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { MorphHeight } from "@envoyos/ui/morph"
import { AnimatePresence, motion } from "motion/react"
import { highlight } from "sugar-high"
import { TextMorph } from "torph/react"

import { FADE, ICON_SWAP, ROTATE_SPRING } from "./motion.ts"

/** A titled block on a page. The id makes it linkable. */
export function Section({
  title,
  id,
  children,
  lead
}: {
  readonly title: string
  readonly id?: string
  readonly lead?: ReactNode
  readonly children: ReactNode
}) {
  const anchor = id ?? title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")
  return (
    <section aria-labelledby={anchor} className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1.5">
        <h2
          id={anchor}
          className="scroll-mt-24 text-[15px] leading-6 font-[560] tracking-[-0.012em] text-fg"
        >
          <a href={`#${anchor}`} className="outline-none focus-visible:underline">
            {title}
          </a>
        </h2>
        {lead ? <p className="max-w-[620px] text-sm leading-[22px] text-fg-muted">{lead}</p> : null}
      </div>
      {children}
    </section>
  )
}

const STAGES = {
  plain: "bg-bg",
  beige: "bg-bg",
  white: "bg-panel",
  // The table header's tint: a demo that needs to stand off the page without a raised card colour.
  tinted: "bg-bg-2/50",
  dots: "bg-bg bg-[radial-gradient(circle,var(--color-border-strong)_1px,transparent_1px)] [background-size:16px_16px]"
} as const

const MIN_HEIGHTS = {
  sm: "min-h-28",
  md: "min-h-44",
  lg: "min-h-64",
  xl: "min-h-[440px]"
} as const

const OPEN = { rotate: 90 } as const
const CLOSED = { rotate: 0 } as const

/** A live demo on a stage, with its source a tap away. */
export function Preview({
  children,
  code,
  stage = "plain",
  height = "md",
  className
}: {
  readonly children: ReactNode
  readonly code?: string
  readonly stage?: keyof typeof STAGES
  readonly height?: keyof typeof MIN_HEIGHTS
  readonly className?: string
}) {
  const [showCode, setShowCode] = useState(false)
  const toggle = useCallback(() => setShowCode((value) => !value), [])
  return (
    <div className="overflow-hidden rounded-lg border border-hairline">
      <div
        className={cn(
          "relative flex flex-wrap items-center justify-center gap-3 px-4 py-7 sm:px-6 sm:py-8",
          STAGES[stage],
          MIN_HEIGHTS[height],
          className
        )}
      >
        {children}
      </div>
      {code ?
        (
          <div className="border-t border-hairline bg-bg-2/50 dark:bg-bg">
            <button
              type="button"
              onClick={toggle}
              aria-expanded={showCode}
              className="flex h-9 w-full items-center gap-2 px-4 text-xs font-medium text-fg-muted transition-colors hover:text-ink focus-ring"
            >
              <motion.svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                aria-hidden="true"
                animate={showCode ? OPEN : CLOSED}
                transition={ROTATE_SPRING}
              >
                <path
                  d="m4.5 2.5 3.5 3.5-3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.svg>
              <TextMorph>{showCode ? "Hide code" : "Show code"}</TextMorph>
            </button>
            <MorphHeight>
              <AnimatePresence initial={false}>
                {showCode ?
                  (
                    <motion.div {...FADE}>
                      <CodeBlock code={code} flush />
                    </motion.div>
                  ) :
                  null}
              </AnimatePresence>
            </MorphHeight>
          </div>
        ) :
        null}
    </div>
  )
}

export function CodeBlock({
  code,
  flush = false
}: {
  readonly code: string
  readonly flush?: boolean
}) {
  const [copied, setCopied] = useState(false)
  // One reset timer, restarted on each copy, so rapid presses keep "Copied" up until the last one settles.
  const reset = useRef(0)
  const trimmed = code.trim()
  const html = useMemo(() => ({ __html: highlight(trimmed) }), [trimmed])
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(trimmed)
    setCopied(true)
    window.clearTimeout(reset.current)
    reset.current = window.setTimeout(() => setCopied(false), 1400)
  }, [trimmed])
  // sugar-high escapes the source it tokenises.
  // oxlint-disable-next-line react/no-danger
  const highlighted = <code dangerouslySetInnerHTML={html} />
  return (
    <div
      className={cn(
        "relative bg-bg-2",
        flush ? "border-t border-hairline" : "rounded-xl shadow-hairline"
      )}
    >
      <pre className="overflow-x-auto p-4 pr-14 font-mono text-[13px] leading-[21px]">{highlighted}</pre>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy code"}
        onClick={copy}
        className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-md text-icon transition-[color,background-color,scale] duration-150 hover:bg-hover hover:text-ink active:scale-90 focus-ring"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={copied ? "done" : "copy"} {...ICON_SWAP}>
            {copied ?
              <CheckIcon className="size-4" aria-hidden="true" /> :
              <CopyIcon className="size-4" aria-hidden="true" />}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  )
}

export interface PropRow {
  readonly name: string
  readonly type: string
  readonly default?: string
  readonly description: string
}

const PROP_COLUMNS = ["Prop", "Type", "Default", "Description"] as const

export function PropsTable({
  rows,
  columns = PROP_COLUMNS
}: {
  readonly rows: ReadonlyArray<PropRow>
  readonly columns?: readonly [string, string, string, string]
}) {
  return (
    <div className="overflow-x-auto rounded-xl shadow-hairline">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead>
          <tr className="bg-bg-2/50 text-[11px] font-semibold tracking-[0.06em] text-fg-subtle uppercase">
            {columns.map((column) => (
              <th key={column} scope="col" className="h-10 px-4">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-hairline align-top">
              <td className="px-4 py-3 font-mono text-[13px] text-accent-700">{row.name}</td>
              <td className="px-4 py-3 font-mono text-[12px] text-fg-muted">{row.type}</td>
              <td className="px-4 py-3 font-mono text-[12px] text-fg-muted">
                {row.default ?? "—"}
              </td>
              <td className="px-4 py-3 text-fg">{row.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A labelled cell for showing variants side by side. */
export function Specimen({
  label,
  children,
  className
}: {
  readonly label: string
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <div className="flex min-h-12 items-center justify-center">{children}</div>
      <span className="font-mono text-[11px] text-fg-subtle">{label}</span>
    </div>
  )
}

export function Note({
  children,
  tone = "neutral"
}: {
  readonly children: ReactNode
  readonly tone?: "neutral" | "do" | "dont"
}) {
  return (
    <div
      className={cn(
        "rounded-xl px-4 py-3 text-sm leading-[22px]",
        tone === "neutral" && "bg-bg text-fg shadow-hairline",
        tone === "do" && "bg-valid-tint text-valid-fg",
        tone === "dont" && "bg-danger-tint text-danger-fg"
      )}
    >
      {children}
    </div>
  )
}
