import { type Progress, progressLine } from "@envoyos/tide-domain/cadence/Cadence"

import { cn } from "../../lib/cn.ts"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"

const SIZE = 36
const STROKE = 3
// Two rings, a stroke and a gap apart: posts outside, replies inside.
const OUTER = SIZE / 2 - STROKE / 2
const INNER = OUTER - STROKE - 1.5

const shareOf = ({ done, target }: { readonly done: number; readonly target: number }) =>
  target <= 0 ? 0 : Math.min(1, done / target)

function Arc(
  { radius, share, className }: { readonly radius: number; readonly share: number; readonly className: string }
) {
  const length = 2 * Math.PI * radius
  return (
    <>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={radius} fill="none" strokeWidth={STROKE} className="stroke-bg-3" />
      {share <= 0 ? null : (
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - share)}
          className={cn(
            "transition-[stroke-dashoffset] duration-500 ease-snappy motion-reduce:transition-none",
            className
          )}
        />
      )}
    </>
  )
}

function Line({ swatch, count, words }: {
  readonly swatch: string
  readonly count: { readonly done: number; readonly target: number }
  readonly words: string
}) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <i aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", swatch)} />
      <span>
        <span className="font-medium text-fg tabular">{count.done}</span>
        {` of ${count.target} ${words}`}
      </span>
    </span>
  )
}

/**
 * One account's day against its cadence: two rings, posts outside and replies inside, each filling as the day's
 * count reaches its target (and staying full past it), with the counts beside it in words. Without a cadence the
 * rings stay empty and say so. Screen readers hear the whole line: "@x: 2 of 3 posts, 9 of 15 replies".
 *
 * @since 0.0.1
 * @category components
 * @stability unstable
 */
export function ProgressRing({ account, progress, className }: {
  readonly account: AccountRef
  /** The day's counts against the cadence; `null` when the account has no cadence. */
  readonly progress: Progress | null
  readonly className?: string
}) {
  const label = progress === null ? `@${account.handle}: no cadence set` : progressLine(account.handle, progress)
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="relative grid size-9 shrink-0 place-items-center">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
          <Arc radius={OUTER} share={progress === null ? 0 : shareOf(progress.posts)} className="stroke-chart-1" />
          <Arc radius={INNER} share={progress === null ? 0 : shareOf(progress.replies)} className="stroke-chart-2" />
        </svg>
        <AccountAvatar account={account} size="xs" />
      </span>
      <span aria-hidden="true" className="flex flex-col text-[12px] leading-4 text-fg-muted">
        {progress === null ?
          (
            <>
              <span className="font-medium text-fg">@{account.handle}</span>
              <span>No cadence set</span>
            </>
          ) :
          (
            <>
              <Line swatch="bg-chart-1" count={progress.posts} words={progress.posts.target === 1 ? "post" : "posts"} />
              <Line
                swatch="bg-chart-2"
                count={progress.replies}
                words={progress.replies.target === 1 ? "reply" : "replies"}
              />
            </>
          )}
      </span>
    </div>
  )
}
