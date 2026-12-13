import { useAtomValue } from "@effect/atom-react/Hooks"
import { Button } from "@envoyos/tide-ui/button"
import { duration, ease } from "@envoyos/tide-ui/lib/motion"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useCallback } from "react"
import { appName } from "../../../lib/identity.ts"
import { connectionAtom } from "../../../lib/live.ts"

const HIDDEN = { opacity: 0, y: -6, scale: 0.96 } as const
const SHOWN = { opacity: 1, y: 0, scale: 1 } as const
const ENTER = { duration: duration.base, ease: ease.snappy } as const
const FADE = { duration: duration.fast } as const
const GONE = { opacity: 0 } as const

/**
 * A note floating at the top, over the page so nothing moves, while the live stream is down: reconnecting on
 * its own, or this build is older than the server and must reload.
 */
export function ConnectionNote() {
  const connection = useAtomValue(connectionAtom)
  const reduced = useReducedMotion()
  const reload = useCallback(() => window.location.reload(), [])
  const shown = connection === "reconnecting" || connection === "outdated"

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-full flex justify-center px-4 pt-2"
    >
      <AnimatePresence>
        {shown ?
          (
            <motion.div
              initial={reduced ? false : HIDDEN}
              animate={SHOWN}
              exit={reduced ? GONE : HIDDEN}
              transition={reduced ? FADE : ENTER}
              className="pointer-events-auto flex h-9 items-center gap-3 rounded-full bg-popover ps-3.5 pe-1 text-[13px] font-medium text-fg shadow-raised"
            >
              <span className="relative flex size-2" aria-hidden="true">
                <span className="absolute inset-0 animate-ping rounded-full bg-warning opacity-60 motion-reduce:animate-none" />
                <span className="relative size-2 rounded-full bg-warning" />
              </span>
              {connection === "outdated" ? `${appName} was updated` : "Reconnecting…"}
              {connection === "outdated" ?
                <Button size="xs" shape="pill" onClick={reload}>Reload</Button> :
                <span className="w-2" />}
            </motion.div>
          ) :
          null}
      </AnimatePresence>
    </div>
  )
}
