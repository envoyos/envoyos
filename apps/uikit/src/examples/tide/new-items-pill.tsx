import { ArrowUpIcon } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import { ease } from "@envoyos/ui/lib/motion"
import { avatarSource } from "./post/media-sources.ts"

/** A face on the pill: whose post a new item answers, or the account it is for. */
export interface PillFace {
  readonly id: string
  readonly name: string
  readonly avatarUrl: string | null
  /** The fallback's colour behind the initial; seeded from the name when `null`. */
  readonly colour: string | null
}

const SHOWN = { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: ease.quickOut } }
const HIDDEN = { opacity: 0, y: -12, scale: 0.96, transition: { duration: 0.16, ease: ease.quickOut } }
const STILL_SHOWN = { opacity: 1, transition: { duration: 0.12 } }
const STILL_HIDDEN = { opacity: 0, transition: { duration: 0.12 } }

/**
 * X's "new posts" pill: floating under the top bar while there are new items the list holds back, an arrow, up to
 * three faces and the label, in X's blue. Pressing it is the list's to handle (show them, go to the top); it leaves
 * once `count` is back to nothing. It never moves what is under it.
 */
export function NewItemsPill({
  count,
  faces,
  label,
  onReveal,
  className
}: {
  /** How many wait; nothing shows at none. */
  readonly count: number
  /** Up to three faces, newest first. */
  readonly faces: ReadonlyArray<PillFace>
  /** What it says: "New suggestions". */
  readonly label: string
  readonly onReveal: () => void
  readonly className?: string
}) {
  const reduced = useReducedMotion() ?? false
  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.25rem)] z-20 flex justify-center px-4",
        className
      )}
    >
      <AnimatePresence>
        {count === 0 ? null : (
          <motion.button
            key="pill"
            type="button"
            onClick={onReveal}
            initial={reduced ? STILL_HIDDEN : HIDDEN}
            animate={reduced ? STILL_SHOWN : SHOWN}
            exit={reduced ? STILL_HIDDEN : HIDDEN}
            aria-label={`${label}: ${count}. Show them`}
            data-slot="new-items-pill"
            className="pointer-events-auto flex h-10 items-center gap-2 rounded-full bg-accent-solid ps-3 pe-4 text-[15px] leading-5 font-semibold text-white shadow-[0_4px_16px_rgb(29_155_240/0.35),0_1px_3px_rgb(0_0_0/0.2)] outline-none transition-[background-color,scale] duration-150 ease-quick-out hover:bg-accent-solid-hover focus-visible:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-accent)] active:scale-[0.97] motion-reduce:transition-none"
          >
            <ArrowUpIcon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={2.5} />
            {faces.length === 0 ? null : (
              <span aria-hidden="true" className="flex -space-x-2">
                {faces.map((face) => (
                  <Avatar
                    key={face.id}
                    name={face.name}
                    size="sm"
                    className="ring-2 ring-accent-solid"
                    {...(face.colour === null ? {} : { color: face.colour })}
                    {...(face.avatarUrl === null ? {} : { src: avatarSource(face.avatarUrl, 28) })}
                  />
                ))}
              </span>
            )}
            <span>{label}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
