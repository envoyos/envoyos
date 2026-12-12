import { type ReactNode, useId } from "react"

import { BookmarkCheckIcon, CircleSlashIcon, FlaskConicalIcon, TrophyIcon } from "lucide-react"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Meter } from "@envoyos/ui/meter"

/** One arm of an experiment as its card shows it, already in words. */
export interface ExperimentArmView {
  readonly name: string
  /** What the arm sets: "a question", "evening". */
  readonly value: string
  readonly posts: number
  /** Posts it needs before it is judged. */
  readonly target: number
  /** Suggestions on this arm still open. */
  readonly open: number
  /** Its median against the account's: "1.4× your median"; `null` before any post. */
  readonly median: string | null
  /** Against the first arm, in words; `null` on the first arm. */
  readonly interval: string | null
}

export interface ExperimentCardProps {
  readonly question: string
  /** What it varies: "How it opens". */
  readonly variable: string
  readonly phase: "running" | "due" | "done" | "abandoned"
  /** "12 days left", "Finished 3 Dec". */
  readonly when: string
  readonly arms: ReadonlyArray<ExperimentArmView>
  /** What the agent concluded, once done. */
  readonly verdict?: string | null
  /** The lesson it wrote: a link element to it in memory. */
  readonly lesson?: ReactNode
  /** Stops a running experiment; asked to confirm by whoever passes it. */
  readonly onAbandon?: () => void
  readonly className?: string
}

const PHASE = {
  running: { label: "Running", tone: "accent", icon: FlaskConicalIcon },
  due: { label: "Ready to judge", tone: "live", icon: FlaskConicalIcon },
  done: { label: "Finished", tone: "neutral", icon: TrophyIcon },
  abandoned: { label: "Abandoned", tone: "outline", icon: CircleSlashIcon }
} as const

function ArmRow({ arm, live }: { readonly arm: ExperimentArmView; readonly live: boolean }) {
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[14px] leading-5">
        <span className="min-w-0">
          <span className="font-semibold text-fg">{arm.name}</span>
          <span className="text-fg-muted">{`: ${arm.value}`}</span>
        </span>
        <span className="text-[13px] text-fg-muted tabular">
          {arm.median === null ? "No posts yet" : arm.median}
        </span>
      </div>
      {live ?
        (
          <Meter
            aria-label={`${arm.name}: ${arm.posts} of ${arm.target} posts`}
            value={Math.min(arm.posts, arm.target)}
            max={arm.target}
            showValue={false}
            warnAt={2}
            dangerAt={2}
          />
        ) :
        null}
      <p className="text-[13px] leading-[18px] text-fg-muted">
        <span className="tabular">{`${arm.posts} of ${arm.target} posts`}</span>
        {arm.open === 0 ? null : <span>{`, ${arm.open} waiting to post`}</span>}
      </p>
      {arm.interval === null ? null : <p className="text-[13px] leading-[18px] text-fg text-pretty">{arm.interval}</p>}
    </li>
  )
}

/**
 * One experiment: its question, what it varies, where it stands and when it ends, then each arm with its posts
 * against what it needs (a meter while it runs), its median and, past the first, how it compares with the first.
 * Finished, the verdict and a link to the lesson; running, Abandon.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function ExperimentCard({
  question,
  variable,
  phase,
  when,
  arms,
  verdict,
  lesson,
  onAbandon,
  className
}: ExperimentCardProps) {
  const id = useId()
  const { label, tone, icon: Icon } = PHASE[phase]
  const live = phase === "running" || phase === "due"
  return (
    <article
      aria-labelledby={id}
      data-phase={phase}
      className={cn("flex flex-col gap-3 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2", className)}
    >
      <header className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[13px] leading-[18px] text-fg-muted">
          <Badge size="sm" tone={tone}>
            <Icon aria-hidden="true" />
            {label}
          </Badge>
          <span>{variable}</span>
          <span className="ms-auto tabular">{when}</span>
        </div>
        <h3 id={id} className="text-[16px] leading-6 font-semibold text-fg text-pretty">{question}</h3>
      </header>
      <ul className="flex flex-col [&>li+li]:shadow-[inset_0_1px_0_var(--color-hairline)]">
        {arms.map((arm) => <ArmRow key={arm.name} arm={arm} live={live} />)}
      </ul>
      {phase === "due" ?
        (
          <p className="text-[13px] leading-[18px] text-fg-muted">
            Every arm has its posts. Your agent judges it at the next weekly review.
          </p>
        ) :
        null}
      {verdict === undefined || verdict === null ?
        null :
        <p className="rounded-[10px] bg-bg-3 px-3 py-2.5 text-[14px] leading-5 text-fg text-pretty">{verdict}</p>}
      {lesson === undefined || lesson === null ?
        null :
        (
          <p className="flex items-center gap-1.5 text-[13px] leading-[18px] text-fg-muted [&_a]:font-medium [&_a]:text-fg [&_a]:hover:underline">
            <BookmarkCheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {lesson}
          </p>
        )}
      {live && onAbandon !== undefined ?
        (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={onAbandon}>Abandon</Button>
          </div>
        ) :
        null}
    </article>
  )
}
