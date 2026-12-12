import { useMemo } from "react"

import { Meter, MeterIndicator, MeterTrack } from "@ui-sdk/react/meter"
import { odometer } from "torph/plugins/odometer"
import { TextMorph } from "torph/react"

import { cn } from "@envoyos/ui/lib/cn"

export type NicheLevel = "scattered" | "focused" | "strong" | "pure"

const ODOMETER = [odometer()]

/** X's marks (`research/x-algorithm.md`): an account read as one topic is shown to that topic's readers. */
const MARKS = [
  { at: 50, label: "Focused" },
  { at: 75, label: "Strong" },
  { at: 90, label: "Pure" }
] as const

const LEVEL: Readonly<Record<NicheLevel, { readonly label: string; readonly tone: string }>> = {
  scattered: { label: "Scattered", tone: "bg-warning-tint text-warning-fg" },
  focused: { label: "Focused", tone: "bg-accent-100 text-accent-700 dark:text-accent" },
  strong: { label: "Strong", tone: "bg-accent-100 text-accent-700 dark:text-accent" },
  pure: { label: "Pure", tone: "bg-valid-tint text-valid-fg" }
}

function Mark({ at, label, reached }: { readonly at: number; readonly label: string; readonly reached: boolean }) {
  const style = useMemo(() => ({ insetInlineStart: `${at}%` }), [at])
  return (
    <span
      style={style}
      className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-1 rtl:translate-x-1/2"
    >
      <i className={cn("h-3 w-0.5 rounded-full", reached ? "bg-bg" : "bg-fg-faint")} />
      <span className={cn("text-[11px] leading-4 whitespace-nowrap", reached ? "text-fg" : "text-fg-subtle")}>
        {label}
      </span>
    </span>
  )
}

/**
 * How focused an account is: of its latest originals, the share on its pillars, large, with its level named; a meter
 * with X's 50, 75 and 90% marks; and the posts themselves, oldest to newest, each filled when on topic and hollow
 * when not (shape as well as colour).
 */
export function NicheMeter({
  share,
  level,
  onTopic,
  posts,
  latest,
  className
}: {
  /** 0 to 1; `null` with no posts. */
  readonly share: number | null
  readonly level: NicheLevel | null
  readonly onTopic: number
  readonly posts: number
  /** The latest originals, newest first: whether each was on the pillars. */
  readonly latest: ReadonlyArray<boolean>
  readonly className?: string
}) {
  const percent = share === null ? 0 : Math.round(share * 100)
  const oldestFirst = useMemo(() => latest.toReversed(), [latest])
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <span className="text-[32px] leading-[38px] font-semibold tracking-[-0.04em] text-fg">
          {share === null ? "–" : <TextMorph plugins={ODOMETER} className="tabular">{`${percent}%`}</TextMorph>}
        </span>
        {level === null ? null : (
          <span
            className={cn(
              "mb-1.5 inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold",
              LEVEL[level].tone
            )}
          >
            {LEVEL[level].label}
          </span>
        )}
        <span className="mb-1.5 basis-full text-[13px] leading-[18px] text-fg-muted">
          {posts === 0 ? "No posts of yours yet" : `${onTopic} of your last ${posts} posts on your pillars`}
        </span>
      </div>

      <div className="relative pb-5">
        <Meter
          value={percent}
          aria-label="Share of posts on your pillars"
          aria-valuetext={`${percent}%${level === null ? "" : `, ${LEVEL[level].label}`}`}
        >
          <MeterTrack className="relative h-3 overflow-hidden rounded-full bg-bg-3">
            <MeterIndicator className="absolute inset-y-0 start-0 rounded-full bg-chart-1 transition-[width] duration-700 ease-snappy motion-reduce:transition-none" />
          </MeterTrack>
        </Meter>
        <div aria-hidden="true" className="absolute inset-x-0 top-0">
          {MARKS.map((mark) => <Mark key={mark.at} at={mark.at} label={mark.label} reached={percent >= mark.at} />)}
        </div>
      </div>

      {oldestFirst.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <ol aria-label="Your latest posts, oldest first" className="flex flex-wrap gap-1.5">
            {oldestFirst.map((on, index) => (
              <li
                // Posts have no other identity here than their place in the run.
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                aria-label={on ? "On topic" : "Off topic"}
                className={cn(
                  "size-3.5 rounded-full",
                  on ? "bg-chart-1" : "shadow-[inset_0_0_0_1.5px_var(--color-fg-subtle)]"
                )}
              />
            ))}
          </ol>
          <span aria-hidden="true" className="flex items-center gap-4 text-[12px] leading-4 text-fg-muted">
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-chart-1" />On topic
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--color-fg-subtle)]" />Off topic
            </span>
            <span className="ms-auto">Oldest to newest</span>
          </span>
        </div>
      )}
    </div>
  )
}
