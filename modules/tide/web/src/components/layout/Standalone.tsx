import { duration, ease } from "@envoyos/tide-ui/lib/motion"
import { DropMark, Lockup } from "@envoyos/tide-ui/tide/logo"
import { motion, useReducedMotion } from "motion/react"
import type { ReactNode } from "react"

const RISE = { opacity: 0, y: 8 } as const
const REST = { opacity: 1, y: 0 } as const
const SETTLE = { duration: duration.slow, ease: ease.snappy } as const

/**
 * A page of its own, outside the app's frame, for signing in, joining, and what to do when the session ended or the
 * app must reload: the wordmark at the top, then one centred column that rises in, its title the page's `h1`.
 */
export function Standalone({
  title,
  lead,
  children,
  footer
}: {
  readonly title: ReactNode
  /** One line under the title, only when it changes what the person does. */
  readonly lead?: ReactNode
  readonly children?: ReactNode
  /** A quiet line under the actions, like the way to sign in instead. */
  readonly footer?: ReactNode
}) {
  const reduced = useReducedMotion()
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="flex h-16 items-center px-5 pt-[env(safe-area-inset-top)] sm:px-8">
        <Lockup size="sm" className="text-ink" />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-[max(64px,env(safe-area-inset-bottom))]">
        <motion.div
          initial={reduced ? false : RISE}
          animate={REST}
          transition={SETTLE}
          className="flex w-full max-w-[360px] flex-col items-center gap-8 text-center"
        >
          <div className="flex flex-col items-center gap-5">
            <span
              aria-hidden="true"
              className="grid size-12 place-items-center text-ink"
            >
              <DropMark size={42} />
            </span>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-[28px] leading-[34px] font-semibold tracking-[-0.03em] text-fg text-balance">
                {title}
              </h1>
              {lead === undefined ?
                null :
                <p className="text-[15px] leading-[22px] text-fg-muted text-pretty">{lead}</p>}
            </div>
          </div>
          {children === undefined ? null : <div className="flex w-full flex-col gap-3 text-start">{children}</div>}
          {footer === undefined ? null : <p className="text-[14px] leading-5 text-fg-muted">{footer}</p>}
        </motion.div>
      </main>
    </div>
  )
}
