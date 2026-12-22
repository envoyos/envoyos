/**
 * The building blocks of a catalog page: sections, live previews with their source, props tables and notes.
 * @stability unstable
 * @since 0.0.1
 */
import { CopyButton } from "@envoyos/ui/copy-button"
import { cn } from "@envoyos/ui/lib/cn"
import { duration, spring } from "@envoyos/ui/lib/motion"
import { MorphHeight } from "@envoyos/ui/morph"
import { TextMorph } from "@envoyos/ui/text-morph"
import { AnimatePresence, motion } from "motion/react"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import { highlight } from "sugar-high"

/**
 * A titled block on a page. The id makes it linkable.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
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

const MIN_HEIGHTS = {
  sm: "min-h-24",
  md: "min-h-36",
  lg: "min-h-56",
  xl: "min-h-80"
} as const

const OPEN = { rotate: 90 } as const
const CLOSED = { rotate: 0 } as const

const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: duration.fast }
} as const

/**
 * A live demo on a stage, with its source a tap away. `code` is an example module's `source`, never a hand-typed
 * string; `apps/uikit/src/test/unit/snippets.test.ts` fails on a literal.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export function Preview({
  children,
  code,
  height = "md",
  className
}: {
  readonly children: ReactNode
  readonly code?: string
  readonly height?: keyof typeof MIN_HEIGHTS
  readonly className?: string
}) {
  const [showCode, setShowCode] = useState(false)
  const toggle = useCallback(() => setShowCode((value) => !value), [])

  return (
    <div
      data-slot="example"
      className="@container/example min-w-0 overflow-hidden rounded-[10px] border border-hairline"
    >
      <div
        className={cn(
          "relative flex min-w-0 flex-wrap items-center justify-center gap-3 px-4 py-6 @max-[340px]/example:px-2 @min-[600px]/example:px-7 @min-[600px]/example:py-7",
          MIN_HEIGHTS[height],
          className
        )}
      >
        {children}
      </div>
      {code ?
        (
          <div className="border-t border-hairline bg-bg">
            <button
              type="button"
              onClick={toggle}
              aria-expanded={showCode}
              className="flex h-9 w-full items-center gap-2 px-4 text-xs font-medium text-fg-muted transition-colors hover:bg-hover hover:text-ink focus-ring focus-visible:-outline-offset-2"
            >
              <motion.svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                aria-hidden="true"
                animate={showCode ? OPEN : CLOSED}
                transition={spring.snappy}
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

/**
 * Highlighted source with a copy button.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export function CodeBlock({
  code,
  flush = false
}: {
  readonly code: string
  readonly flush?: boolean
}) {
  const trimmed = code.trim()
  const html = useMemo(() => ({ __html: highlight(trimmed) }), [trimmed])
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
      <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
        <CopyButton value={trimmed} label="Copy code" iconOnly />
      </div>
    </div>
  )
}

/**
 * One row of a props table.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
export interface PropRow {
  readonly name: string
  readonly type: string
  readonly default?: string
  readonly description: string
}

const PROP_COLUMNS = ["Prop", "Type", "Default", "Description"] as const

/**
 * A component's props: name, type, default and what it does.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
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

/**
 * A labeled cell for showing variants side by side.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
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

/**
 * A short aside. `do` and `dont` mark guidance for and against a pattern.
 * @stability unstable
 * @category catalog
 * @since 0.0.1
 */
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
