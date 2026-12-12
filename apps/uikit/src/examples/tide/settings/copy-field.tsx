import { useCallback, useEffect, useState } from "react"

import { CheckIcon, CopyIcon } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useCopyToClipboard } from "usehooks-ts"

import { Button } from "@envoyos/ui/button"
import { useHaptics } from "@envoyos/ui/haptics"
import { cn } from "@envoyos/ui/lib/cn"
import { ease } from "@envoyos/ui/lib/motion"

// How long the button says "Copied" before it offers to copy again.
const COPIED_MS = 1600
const SWAP = { duration: 0.16, ease: ease.quickOut }
const IN = { opacity: 1, scale: 1, filter: "blur(0px)" }
const OUT = { opacity: 0, scale: 0.6, filter: "blur(2px)" }
const STILL = { opacity: 0 }

/**
 * A value to paste somewhere else, as monospace text with its copy button: a device token on one line, or a config
 * snippet (`block`, kept as written). The button turns into a check for a moment once the value is on the clipboard.
 */
export function CopyField({
  value,
  label,
  block = false,
  className
}: {
  readonly value: string
  /** What is copied, for the button's name: "the token", "the config". */
  readonly label: string
  /** A multi-line snippet, shown in full with its line breaks. */
  readonly block?: boolean
  readonly className?: string
}) {
  const [, copy] = useCopyToClipboard()
  const [copied, setCopied] = useState(false)
  const trigger = useHaptics()
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const press = useCallback(async () => {
    if (!(await copy(value))) return
    trigger("success")
    setCopied(true)
  }, [copy, trigger, value])

  return (
    <div
      className={cn(
        "relative flex min-w-0 gap-2 rounded-[10px] bg-field ps-3 pe-1.5 shadow-[inset_0_0_0_1px_var(--color-hairline)]",
        block ? "items-start py-1.5" : "h-11 items-center",
        className
      )}
    >
      <code
        className={cn(
          "min-w-0 flex-1 font-mono text-[13px] leading-5 text-fg",
          block ? "overflow-x-auto py-1.5 whitespace-pre" : "truncate"
        )}
      >
        {value}
      </code>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={copied ? `Copied ${label}` : `Copy ${label}`}
        onClick={press}
        haptic={false}
        className="shrink-0"
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={copied ? "copied" : "copy"}
            initial={reduced ? STILL : OUT}
            animate={IN}
            exit={reduced ? STILL : OUT}
            transition={SWAP}
            className="grid place-items-center"
          >
            {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          </motion.span>
        </AnimatePresence>
      </Button>
      <span aria-live="polite" className="sr-only">{copied ? "Copied" : ""}</span>
    </div>
  )
}
